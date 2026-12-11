import {
  CheckCircleOutlined,
  CheckOutlined,
  CopyOutlined,
  DeleteOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  LoadingOutlined,
  ExportOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FolderOutlined,
  HistoryOutlined,
  KeyOutlined,
  LinkOutlined,
  LeftOutlined,
  LogoutOutlined,
  MinusCircleOutlined,
  RollbackOutlined,
  SafetyCertificateOutlined,
  ShareAltOutlined,
  StarFilled,
  TeamOutlined,
  StarOutlined,
  UndoOutlined,
} from "@ant-design/icons";
import { Badge, Button, Drawer, Modal, Tooltip, message } from "antd";
import { useEffect, useState, type ReactNode } from "react";
import ActivityList from "../../components/activity/ActivityList";
import ItemIcon from "../../components/itemIcon/ItemIcon";
import { fetcherPost } from "../../configs/axios";
import TotpCode from "../../components/totp/TotpCode";
import useFieldClipboard, { type FieldClipboard } from "../../hooks/useFieldClipboard";
import useTotp from "../../hooks/useTotp";
import useVaultNav from "../../hooks/useVaultNav";
import { useCompanyStore } from "../../store/companyStore";
import { useNoteStore, type Note } from "../../store/noteStore";
import { useVaultStore } from "../../store/vaultStore";
import { reportSecretUse } from "../../utils/activity";
import AccessPanel from "./AccessPanel";
import VersionHistory from "./VersionHistory";
import SendLinkModal from "../../components/secretLink/SendLinkModal";
import "./ItemDetail.scss";
import dayjsExtra from "../../utils/dayjs";
import { cardFieldKind } from "../../utils/cardField";
import { openURL } from "../../utils/isUrl";
import { categoryClass, categoryLabel } from "../../utils/noteCategory";
import {
  HEALTH_HELP,
  HEALTH_TITLE,
  awaitingKey,
  decryptionFailed,
  displayValue,
  healthIssues,
  isSecretField,
  isUrlField,
  maskValue,
  noteBody,
  noteFields,
  notePasskeys,
  type NoteField,
} from "../../utils/noteFields";
import {
  formatRecoveryCodes,
  isRecoveryLabel,
  parseRecoveryCodes,
  recoverySummary,
} from "../../utils/recoveryCodes";
import { isTotpLabel, parseTotp } from "../../utils/totp";
import AttachmentsCard from "./AttachmentsCard";
import { canEditNote, isNoteOwner } from "./NoteActions";
import i18n from "../../i18n";
import { fieldLabel } from "../../i18n/fieldLabel";

const t = i18n.getFixedT(null, "items");

interface ItemDetailProps {
  note: Note;
  trash: boolean;
  onBack: () => void;
  onEdit: () => void;
  onChangePassword: () => void;
  onFavorite: () => void;
  onShare: () => void;
  onDelete: () => void;
  onRestore: () => void;
  onRemoveFromCollection?: () => void;
}

const IconAction = ({
  title,
  icon,
  onClick,
  pressed,
  danger,
}: {
  title: string;
  icon: ReactNode;
  onClick: () => void;
  pressed?: boolean;
  danger?: boolean;
}) => (
  <Tooltip title={title}>
    <Button
      type="text"
      className={danger ? "icon-btn is-danger" : "icon-btn"}
      aria-label={title}
      aria-pressed={pressed}
      icon={icon}
      onClick={onClick}
    />
  </Tooltip>
);

// An authenticator key, shown as the code it makes now. The key itself stays
// out of view; Edit shows it.
const TotpFieldRow = ({
  noteId,
  value,
  clipboard,
}: {
  noteId: number;
  value: string;
  clipboard: FieldClipboard;
}) => {
  const { code, left, period } = useTotp(value);
  const key = `${noteId}-totp`;
  const copied = clipboard.isCopied(key);
  return (
    <div className="field-row">
      <dt className="field-label">{t("oneTimeCode")}</dt>
      <dd className="field-value">
        <TotpCode code={code} left={left} period={period} />
      </dd>
      <div className="field-actions">
        <IconAction
          title={copied ? t("copied") : t("copyOneTimeCode")}
          icon={copied ? <CheckOutlined className="field-copied" /> : <CopyOutlined />}
          onClick={() => {
            if (!code) return;
            // i18n-ignore: stored field name (translated on screen by fieldLabel)
            reportSecretUse(noteId, "field_copied", "One-time code");
            // i18n-ignore: stored field name
            clipboard.copy(code, key, "One-time code", true);
          }}
        />
      </div>
    </div>
  );
};

// Recovery codes: how many are left, and, once shown, each code with copy and
// a used mark (each works only once).
const RecoveryCodesRow = ({
  note,
  field,
  editable,
  clipboard,
  onSaved,
}: {
  note: Note;
  field: NoteField;
  editable: boolean;
  clipboard: FieldClipboard;
  onSaved: () => void;
}) => {
  const updateNote = useNoteStore((state) => state.updateNote);
  const [value, setValue] = useState(field.value);
  const [saving, setSaving] = useState(false);
  useEffect(() => setValue(field.value), [field.value]);

  const codes = parseRecoveryCodes(value);
  const { left, total } = recoverySummary(codes);
  const rowKey = `${note.id}-recovery-${field.label}`;
  const shown = clipboard.isVisible(rowKey);

  const toggleUsed = async (index: number) => {
    const nextValue = formatRecoveryCodes(
      codes.map((item, at) => (at === index ? { ...item, used: !item.used } : item))
    );
    const all = noteFields(note);
    const at = all.findIndex((item) => item.label === field.label && item.value === field.value);
    if (at < 0) return;
    const content = note.content && typeof note.content === "object" ? note.content : {};
    setValue(nextValue);
    setSaving(true);
    try {
      await updateNote(note.id, {
        content: {
          ...content,
          customFields: all.map((item, i) => (i === at ? { ...item, value: nextValue } : item)),
        },
      } as Partial<Note>);
      onSaved();
    } catch {
      setValue(field.value);
      message.error(t("couldNotSaveTheChange"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="field-row recovery-row">
      <dt className="field-label">{fieldLabel(field.label)}</dt>
      <dd className="field-value">
        {total ? (
          <span className={`recovery-count${left <= 2 ? " is-low" : ""}`}>
            {left === 0
              ? t("allUsedGetNewCodes", { total })
              : `${t("codesLeft", { left, total })}${left <= 2 ? t("getNewCodesSoon") : ""}`}
          </span>
        ) : (
          <span className="mono">{shown ? value : "••••••••"}</span>
        )}
      </dd>
      <div className="field-actions">
        <IconAction
          title={shown ? t("hideRecoveryCodes") : t("showRecoveryCodes")}
          icon={shown ? <EyeInvisibleOutlined /> : <EyeOutlined />}
          pressed={shown}
          onClick={() => {
            if (!shown) reportSecretUse(note.id, "field_revealed", field.label);
            clipboard.toggleVisible(rowKey);
          }}
        />
      </div>
      {shown && total > 0 && (
        <div className="recovery-panel">
          <ul className="recovery-list">
            {codes.map((item, index) => {
              const key = `${rowKey}-${index}`;
              const copied = clipboard.isCopied(key);
              return (
                <li key={item.code} className={item.used ? "is-used" : undefined}>
                  <span className="mono recovery-code">{item.code}</span>
                  {item.used && <span className="recovery-used">{t("used")}</span>}
                  <span className="recovery-actions">
                    {!item.used && (
                      <IconAction
                        title={copied ? t("copied") : t("copyCode")}
                        icon={
                          copied ? <CheckOutlined className="field-copied" /> : <CopyOutlined />
                        }
                        onClick={() => {
                          reportSecretUse(note.id, "field_copied", field.label);
                          clipboard.copy(item.code, key, t("recoveryCode"), true);
                        }}
                      />
                    )}
                    {editable && (
                      <IconAction
                        title={item.used ? t("markAsNotUsed") : t("markAsUsed")}
                        icon={item.used ? <UndoOutlined /> : <CheckCircleOutlined />}
                        onClick={() => !saving && toggleUsed(index)}
                      />
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="recovery-help">
            {t("eachCodeWorksOnceMark")}
          </p>
        </div>
      )}
    </div>
  );
};

const ItemDetail = ({
  note,
  trash,
  onBack,
  onEdit,
  onChangePassword,
  onFavorite,
  onShare,
  onDelete,
  onRestore,
  onRemoveFromCollection,
}: ItemDetailProps) => {
  const clipboard = useFieldClipboard();
  const nav = useVaultNav();
  const companies = useCompanyStore((state) => state.companies);
  const refreshVault = useVaultStore((state) => state.refresh);
  const bumpList = useVaultStore((state) => state.bumpList);
  const [activityOpen, setActivityOpen] = useState(false);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const owner = isNoteOwner(note);
  const editable = canEditNote(note) && !trash && !decryptionFailed(note);
  const fields = noteFields(note).filter((field) => field.value.trim());
  const passkeys = notePasskeys(note);
  const body = noteBody(note);
  const issues = trash ? [] : healthIssues(note);
  const collections = note.collections?.length
    ? note.collections
    : note.collection
      ? [note.collection]
      : [];
  const companyId = collections.find((collection) => collection.companyId)?.companyId ?? null;
  const companyRole = companyId
    ? companies.find((company) => company.id === companyId)?.role
    : undefined;
  // The API shows an item's history to its owner, and to company owners/admins.
  const canSeeActivity = companyId
    ? companyRole === "owner" || companyRole === "admin"
    : owner;
  // Shared with you on its own (not through a collection): you can drop it from
  // your list. Items from a shared collection leave with the collection.
  const sharedDirectly = !!(note as Note & { sharedDirectly?: boolean }).sharedDirectly;
  const canLeave = !owner && sharedDirectly && !companyId && !trash;
  // People besides the owner who can open it; sent to whoever manages access.
  const accessCount = (note as Note & { accessCount?: number }).accessCount;
  const peopleText = (count: number) =>
    t("peopleHaveAccess", { count });

  const afterLeaving = () => {
    nav.selectItem(null);
    bumpList();
    refreshVault();
  };

  const leaveCollection = (collection: { id: number; name: string }) =>
    Modal.confirm({
      title: t("leave", { name: collection.name }),
      content:
        t("youStopSeeingEveryItem"),
      okText: t("leaveCollection"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await fetcherPost(`/api/collections/${collection.id}/leave`, {});
          message.success(t("youLeft", { name: collection.name }));
          afterLeaving();
        } catch (err: any) {
          message.error(err?.message || t("couldNotLeaveTheCollection"));
        }
      },
    });

  const leave = () =>
    Modal.confirm({
      title: t("removeFromYourList"),
      content: t("ownerKeeps", { owner: note.sharedByName || t("theOwner"), title: note.title }),
      okText: t("remove"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          const result = await fetcherPost(`/api/notes/${note.id}/leave`, {});
          const via: { id: number; name: string }[] = result?.collections || [];
          if (via.length) {
            // Still visible through a shared collection: offer to leave that too.
            if (result.removed) bumpList();
            leaveCollection(via[0]);
            return;
          }
          message.success(t("removedFromYourList"));
          afterLeaving();
        } catch (err: any) {
          message.error(err?.message || t("couldNotRemoveTheItem"));
        }
      },
    });

  const toggleSecret = (key: string, label: string) => {
    if (!clipboard.isVisible(key)) reportSecretUse(note.id, "field_revealed", label);
    clipboard.toggleVisible(key);
  };

  const copyField = (value: string, key: string, label: string, secret: boolean) => {
    if (secret) reportSecretUse(note.id, "field_copied", label);
    // Card numbers are shown, but still cleared from the clipboard.
    clipboard.copy(value, key, label, secret || cardFieldKind(label) === "number");
  };

  const edited = dayjsExtra(note.updatedAt);
  const created = dayjsExtra(note.createdAt);

  return (
    <div className="detail-body">
      <button type="button" className="detail-back phone-only" onClick={onBack}>
        <LeftOutlined />{" "}{t("back")}
      </button>

      <div className="detail-head">
        <ItemIcon note={note} size="lg" />
        <div className="detail-title">
          <h2 className="display-font">{note.title}</h2>
          <div className="chips">
            <span className="chip">
              <span className={`nav-dot ${categoryClass(note.category)}`} />
              {categoryLabel(note.category)}
            </span>
            {collections.map((collection) => (
              <span key={collection.id} className="chip">
                <FolderOutlined />
                {collection.name}
              </span>
            ))}
            {note.isShared && !note.collection?.companyId && (
              <span className="chip is-accent">{t("sharedBy", { name: note.sharedByName || t("someone") })}</span>
            )}
            {!!accessCount && !trash && (
              <button
                type="button"
                className="chip is-accent chip-button"
                onClick={() => setAccessOpen(true)}
              >
                <TeamOutlined />
                {peopleText(accessCount)}
              </button>
            )}
            {(note.tags || []).map((tag) => (
              <span key={tag} className="chip">
                #{tag}
              </span>
            ))}
          </div>
        </div>
        <div className="detail-actions">
          {trash ? (
            <>
              {canSeeActivity && (
                <IconAction
                  title={t("activity")}
                  icon={<HistoryOutlined />}
                  onClick={() => setActivityOpen(true)}
                />
              )}
              {owner && (
                <Button icon={<UndoOutlined />} onClick={onRestore}>
                  {t("restore")}
                </Button>
              )}
            </>
          ) : (
            <>
              <IconAction
                title={note.isFavorite ? t("removeFromFavorites") : t("addToFavorites")}
                icon={note.isFavorite ? <StarFilled className="favorite-on" /> : <StarOutlined />}
                pressed={!!note.isFavorite}
                onClick={onFavorite}
              />
              {owner && <IconAction title={t("share2")} icon={<ShareAltOutlined />} onClick={onShare} />}
              {canSeeActivity && (
                <Badge
                  className="access-action"
                  count={accessCount || 0}
                  size="small"
                  offset={[-6, 6]}
                >
                  <IconAction
                    title={accessCount ? t("whoHasAccess", { accessCount }) : t("whoHasAccess2")}
                    icon={<TeamOutlined />}
                    onClick={() => setAccessOpen(true)}
                  />
                </Badge>
              )}
              {canSeeActivity && (
                <IconAction
                  title={t("activity")}
                  icon={<HistoryOutlined />}
                  onClick={() => setActivityOpen(true)}
                />
              )}
              {editable && (
                <IconAction
                  title={t("sendAsAOneTime")}
                  icon={<LinkOutlined />}
                  onClick={() => setLinkOpen(true)}
                />
              )}
              {editable && (
                <IconAction
                  title={t("versionHistory")}
                  icon={<RollbackOutlined />}
                  onClick={() => setVersionsOpen(true)}
                />
              )}
              {canLeave && (
                <IconAction
                  title={t("removeFromMyList")}
                  icon={<LogoutOutlined />}
                  onClick={leave}
                />
              )}
              {onRemoveFromCollection && (
                <IconAction
                  title={t("removeFromThisCollection")}
                  icon={<MinusCircleOutlined />}
                  onClick={onRemoveFromCollection}
                />
              )}
              {owner && (
                <IconAction title={t("moveToTrash")} icon={<DeleteOutlined />} onClick={onDelete} />
              )}
              {editable && (
                <Button icon={<EditOutlined />} onClick={onEdit}>
                  {t("edit")}
                </Button>
              )}
            </>
          )}
        </div>
      </div>

      {awaitingKey(note) ? (
        <div className="alert is-waiting" role="status">
          <LoadingOutlined className="alert-icon" spin />
          <div className="alert-copy">
            <strong>{t("gettingAccess")}</strong>
            <span>
              {t("anOwnersOrAdmins2keevo")}
            </span>
          </div>
        </div>
      ) : decryptionFailed(note) && (
        <div className="alert is-weak" role="alert">
          <ExclamationCircleOutlined className="alert-icon" />
          <div className="alert-copy">
            <strong>{t("couldNotDecryptThisItem")}</strong>
            <span>{t("itsFieldsCantBeShown")}</span>
          </div>
        </div>
      )}

      {issues.length > 0 && (
        <div className={`alert is-${issues[0]}`}>
          <SafetyCertificateOutlined className="alert-icon" />
          <div className="alert-copy">
            <strong>{issues.map((kind) => HEALTH_TITLE[kind]).join(" · ")}</strong>
            <span>{HEALTH_HELP[issues[0]]}</span>
          </div>
          {editable && (
            <Button size="small" onClick={onChangePassword}>
              {t("changePassword")}
            </Button>
          )}
        </div>
      )}

      {fields.length > 0 && (
        <dl className="fields-card">
          {fields.map((field, index) => {
            if (isRecoveryLabel(field.label)) {
              return (
                <RecoveryCodesRow
                  key={`${note.id}-${index}`}
                  note={note}
                  field={field}
                  editable={editable}
                  clipboard={clipboard}
                  onSaved={bumpList}
                />
              );
            }
            if (isTotpLabel(field.label) && parseTotp(field.value)) {
              return (
                <TotpFieldRow
                  key={`${note.id}-${index}`}
                  noteId={note.id}
                  value={field.value}
                  clipboard={clipboard}
                />
              );
            }
            const key = `${note.id}-${index}`;
            const secret = isSecretField(field.label);
            const url = isUrlField(field);
            const shown = displayValue(field, fields);
            const hidden = secret && !clipboard.isVisible(key);
            const copied = clipboard.isCopied(key);
            return (
              <div key={key} className="field-row">
                <dt className="field-label">{fieldLabel(field.label)}</dt>
                <dd className={`field-value${secret ? " mono" : ""}${url ? " is-link" : ""}`}>
                  {hidden ? maskValue(field, shown) : shown}
                </dd>
                <div className="field-actions">
                  {secret && (
                    <IconAction
                      title={hidden ? t("show", { label: fieldLabel(field.label) }) : t("hide", { label: fieldLabel(field.label) })}
                      icon={hidden ? <EyeOutlined /> : <EyeInvisibleOutlined />}
                      pressed={!hidden}
                      onClick={() => toggleSecret(key, field.label)}
                    />
                  )}
                  {url && (
                    <IconAction
                      title={t("open", { label: fieldLabel(field.label) })}
                      icon={<ExportOutlined />}
                      onClick={() => openURL(field.value)}
                    />
                  )}
                  <IconAction
                    title={copied ? t("copied") : t("copy", { label: fieldLabel(field.label) })}
                    icon={copied ? <CheckOutlined className="field-copied" /> : <CopyOutlined />}
                    onClick={() => copyField(shown, key, field.label, secret)}
                  />
                </div>
              </div>
            );
          })}
        </dl>
      )}

      {passkeys.length > 0 && (
        <section className="fields-card passkeys-card" aria-label={t("passkeys")}>
          {passkeys.map((passkey) => (
            <div key={passkey.credentialId} className="passkey-row">
              <span className="passkey-icon" aria-hidden="true">
                <KeyOutlined />
              </span>
              <div className="passkey-text">
                <strong>{t("passkeyFor", { rpId: passkey.rpId })}</strong>
                <span>
                  {passkey.userDisplayName || passkey.userName || t("noAccountName")}
                  {passkey.createdAt
                    ? ` · ${t("addedOn", { date: dayjsExtra(passkey.createdAt).format("D MMM YYYY") })}`
                    : ""}
                </span>
              </div>
              <Tooltip title={t("onThatSiteChooseSign")}>
                <span className="passkey-hint">{t("signsInWithTheExtension")}</span>
              </Tooltip>
            </div>
          ))}
        </section>
      )}

      {body && (
        <section className="text-card">
          <div className="text-card-head">
            <span className="field-label">{fields.length ? t("notes") : t("content")}</span>
            <IconAction
              title={clipboard.isCopied(`${note.id}-body`) ? t("copied") : t("copyText")}
              icon={
                clipboard.isCopied(`${note.id}-body`) ? (
                  <CheckOutlined className="field-copied" />
                ) : (
                  <CopyOutlined />
                )
              }
              onClick={() => clipboard.copy(body, `${note.id}-body`, t("textWord"))}
            />
          </div>
          <p>{body}</p>
        </section>
      )}

      {note.e2e && !trash && !decryptionFailed(note) && (
        <AttachmentsCard key={note.id} note={note} editable={editable} />
      )}

      {note.comment && (
        <section className="text-card">
          <span className="field-label">{t("comment")}</span>
          <p>{note.comment}</p>
        </section>
      )}

      <p className="detail-meta">
        <Tooltip title={edited.format("LLL")}>
          <time dateTime={edited.toISOString()}>{t("edited", { value: edited.fromNow() })}</time>
        </Tooltip>
        {" · "}
        <time dateTime={created.toISOString()}>{t("createdOn", { date: created.format("D MMM YYYY") })}</time>
      </p>

      <Drawer
        title={t("activity2", { title: note.title })}
        open={activityOpen}
        onClose={() => setActivityOpen(false)}
        width={440}
        destroyOnClose
      >
        <ActivityList url={`/api/notes/${note.id}/activity`} withTitle={false} />
      </Drawer>

      <SendLinkModal open={linkOpen} note={note} onClose={() => setLinkOpen(false)} />

      <Drawer
        title={t("versionHistory2", { title: note.title })}
        open={versionsOpen}
        onClose={() => setVersionsOpen(false)}
        width={460}
        destroyOnClose
      >
        <VersionHistory
          note={note}
          onRestored={() => {
            bumpList();
            refreshVault();
          }}
        />
      </Drawer>

      <Drawer
        title={t("whoHasAccess3", { title: note.title })}
        open={accessOpen}
        onClose={() => setAccessOpen(false)}
        width={460}
        destroyOnClose
      >
        <AccessPanel
          noteId={note.id}
          isOwner={owner}
          onAddPeople={() => {
            setAccessOpen(false);
            onShare();
          }}
          onChanged={bumpList}
        />
      </Drawer>
    </div>
  );
};

export default ItemDetail;
