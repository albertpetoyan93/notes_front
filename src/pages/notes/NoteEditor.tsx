import {
  CameraOutlined,
  DeleteOutlined,
  DesktopOutlined,
  PictureOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FileTextOutlined,
  KeyOutlined,
  PlusOutlined,
  ScanOutlined,
  SyncOutlined,
} from "@ant-design/icons";
import { Button, Dropdown, Form, Input, Modal, Select, Switch, Tooltip, message } from "antd";
import { useEffect, useMemo, useRef, useState, type ClipboardEvent } from "react";
import ItemIcon from "../../components/itemIcon/ItemIcon";
import TotpCode from "../../components/totp/TotpCode";
import useTotp from "../../hooks/useTotp";
import {
  RECOVERY_FIELD_LABEL,
  isRecoveryLabel,
  normalizeRecoveryCodes,
  parseRecoveryCodes,
  recoverySummary,
} from "../../utils/recoveryCodes";
import {
  TOTP_FIELD_LABEL,
  canShareScreen,
  canUseCamera,
  isTotpLabel,
  keyQrAccounts,
  readQrImage,
  type KeyQr,
} from "../../utils/totp";
import type { MigratedAccount } from "../../utils/authenticatorMigration";
import { accountMatchScore } from "../../utils/accountMatch";
import QrCameraModal from "../../components/totp/QrCameraModal";
import { CollectionItem, Note, useNoteStore } from "../../store/noteStore";
import { OWNERSHIP_MESSAGES, ownershipChange, ownershipMessage, personalCopy } from "../../utils/ownership";
import {
  CARD_BRANDS,
  CARD_CURRENCIES,
  cardBrandFromFields,
  cardFieldKind,
  cardNumberPlaceholder,
  cvvPlaceholder,
  formatCardField,
  formatCardNumber,
  formatCvv,
  isAmexBrand,
} from "../../utils/cardField";
import { CATEGORY_ORDER, categoryKey, categoryLabel } from "../../utils/noteCategory";
import { secretChanged } from "../../utils/secretChange";
import { fetcherPost } from "../../configs/axios";
import {
  isSecretField,
  noteBody,
  noteFields,
  notePasskeys,
  type NoteField,
  type NotePasskey,
} from "../../utils/noteFields";
import i18n from "../../i18n";
import { plural } from "../../i18n/count";
import { fieldLabel } from "../../i18n/fieldLabel";

const t = i18n.getFixedT(null, "items");

const { TextArea } = Input;

const generatePassword = (length = 20) => {
  const chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*";
  const values = new Uint32Array(length);
  crypto.getRandomValues(values);
  return Array.from(values, (n) => chars[n % chars.length]).join("");
};

// Fields a new item starts with. [label, value] when the field has a usual default.
// i18n-ignore: stored field names (translated on screen by fieldLabel)
const TEMPLATES: Record<string, (string | [string, string])[]> = {
  // i18n-ignore: stored field names
  password: ["Platform", "Username", "Email", "Password", "Key/Pass", "URL", TOTP_FIELD_LABEL],
  // i18n-ignore: stored field names
  command: ["Command"],
  // i18n-ignore: stored field names
  ssh: ["Host", ["Port", "22"], "Username", "Password", "SSH Key Path", "Connection String"],
  // i18n-ignore: stored field names
  db: [["DB_HOST", "localhost"], ["DB_PORT", "5432"], "DB_USER", "DB_NAME", "DB_PASSWORD"],
  // i18n-ignore: stored field names
  address: ["Full name", "Organization", "Email", "Phone", "Address", "Address 2", "City", "State", "Postal code", "Country"],
  // i18n-ignore: stored field names
  card: ["Cardholder", "Brand", "Currency", "Number", "Expires", "CVV", "PIN"],
};

const templateFields = (category: string): NoteField[] =>
  (TEMPLATES[category] || []).map((entry) =>
    Array.isArray(entry) ? { label: entry[0], value: entry[1] } : { label: entry, value: "" }
  );

// Generated passwords go into real password fields, not a PIN or CVV.
const isPasswordField = (label: string) => /pass/i.test(label);

// Under recovery codes: how many were read, so a bad paste shows at once.
const RecoveryHint = ({ value }: { value: string }) => {
  if (!value.trim()) {
    return (
      <span className="field-hint">
        {t("pasteTheCodesOrLoad")}
      </span>
    );
  }
  const codes = parseRecoveryCodes(value);
  if (!codes.length) {
    return <span className="field-hint is-error">{t("noCodesFoundPutOne")}</span>;
  }
  const { left, total } = recoverySummary(codes);
  return (
    <span className="field-hint">
      {plural(total, "code")}
      {left < total ? t("used2", { value: total - left }) : ""}
    </span>
  );
};

// Under an authenticator key: the code it makes now, so it can be checked
// against the site, or why it can't be used.
const TotpHint = ({ value }: { value: string }) => {
  const { config, code, left, period } = useTotp(value);
  if (!value.trim()) {
    return <span className="field-hint">
        {t("pasteTheKeyOrA")}
      </span>;
  }
  if (!config) {
    return (
      <span className="field-hint is-error">
        {t("notAValidKeyUse")}
      </span>
    );
  }
  return (
    <span className="field-hint">
      {t("codeNow")}{" "}<TotpCode code={code} left={left} period={period} size="sm" />
    </span>
  );
};

interface NoteEditorProps {
  note?: Note | null;
  initialCategory?: string;
  collections: CollectionItem[];
  requireCollection?: boolean;
  defaultCollectionId?: number;
  /** The company whose vault this is (its collections belong to it). */
  company?: { id: number; name: string } | null;
  // Fill the first password field with a fresh one (the "Change password" fix).
  freshPassword?: boolean;
  /** A company's minimum password length for its logins. */
  passwordRule?: { length: number; company: string } | null;
  onCancel: () => void;
  onSaved: (note: Note, options?: { copied?: boolean }) => void;
}

// Create or edit an item in place, in the detail pane.
const NoteEditor = ({
  note,
  initialCategory,
  collections,
  requireCollection,
  defaultCollectionId,
  company,
  freshPassword,
  passwordRule,
  onCancel,
  onSaved,
}: NoteEditorProps) => {
  const [form] = Form.useForm();
  const { createNote, updateNote } = useNoteStore();
  const [category, setCategory] = useState("note");
  const [fields, setFields] = useState<NoteField[]>([]);
  // Passkeys for other sites: the editor can only remove them; the server keeps the keys.
  const [passkeys, setPasskeys] = useState<NotePasskey[]>([]);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);
  const [namingField, setNamingField] = useState<number | null>(null);
  const qrInput = useRef<HTMLInputElement>(null);
  const qrTarget = useRef<number | null>(null);
  const codesInput = useRef<HTMLInputElement>(null);
  const codesTarget = useRef<number | null>(null);
  const title = Form.useWatch("title", form) as string | undefined;
  // A QR code with several accounts: which one goes into the key field.
  const [picker, setPicker] = useState<{ index: number; qr: KeyQr } | null>(null);
  // The key field the camera is scanning for.
  const [scanner, setScanner] = useState<{ index: number; source: "camera" | "screen" } | null>(null);

  useEffect(() => {
    if (note) {
      const key = categoryKey(note.category || "note");
      const existing = noteFields(note);
      const collectionIds = note.collections?.length
        ? note.collections.map((collection) => collection.id)
        : note.collectionId
          ? [note.collectionId]
          : [];
      form.setFieldsValue({
        title: note.title,
        category: key,
        collectionIds,
        content: noteBody(note),
        tags: note.tags || [],
        isFavorite: note.isFavorite,
      });
      setCategory(key);
      const passwordAt = freshPassword ? existing.findIndex((field) => isPasswordField(field.label)) : -1;
      setFields(
        existing.map((field, index) =>
          index === passwordAt ? { ...field, value: generatePassword() } : field
        )
      );
      setShown(passwordAt >= 0 ? new Set([passwordAt]) : new Set());
      setPasskeys(notePasskeys(note));
    } else {
      const key = categoryKey(initialCategory || "note");
      form.resetFields();
      form.setFieldsValue({
        category: key,
        collectionIds: defaultCollectionId ? [defaultCollectionId] : [],
      });
      setCategory(key);
      setFields(templateFields(key));
      setShown(new Set());
      setPasskeys([]);
    }
    // Reset only when a different item (or a new one) opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.id, initialCategory, freshPassword]);

  const changeCategory = (value: string) => {
    setCategory(value);
    setFields(templateFields(value));
  };

  const updateField = (index: number, key: keyof NoteField, value: string) =>
    setFields((current) =>
      current.map((field, at) => (at === index ? { ...field, [key]: value } : field))
    );

  const setBrand = (brand: string) =>
    setFields((current) =>
      current.map((field) => {
        const kind = cardFieldKind(field.label);
        if (kind === "brand") return { ...field, value: brand };
        if (kind === "number") return { ...field, value: formatCardNumber(field.value, brand) };
        if (kind === "cvv") return { ...field, value: formatCvv(field.value, brand) };
        return field;
      })
    );

  const putKey = (index: number, account: MigratedAccount, from?: number) => {
    updateField(index, "value", account.uri);
    const who = [account.issuer, account.name].filter(Boolean).join(" · ");
    message.success(
      from && from > 1
        ? t("addedTheKeyForFrom", { value: who || "the account", from })
        : t("authenticatorKeyReadFromThe")
    );
  };

  // A site's QR code, or a Google Authenticator transfer code with one or more accounts.
  const applyQrText = (index: number, text: string) => {
    const qr = keyQrAccounts(text);
    const usable = qr.accounts.filter((account) => account.uri);
    if (!usable.length) {
      throw new Error(qr.accounts[0]?.problem || t("thatQrCodeHasNo"));
    }
    if (usable.length === 1 && qr.accounts.length === 1) {
      putKey(index, usable[0]);
      return;
    }
    // Several accounts: take the one that clearly fits this item, or ask.
    const item = { title: title || "", fields };
    const ranked = usable
      .map((account) => ({ account, score: accountMatchScore(item, account) }))
      .sort((a, b) => b.score - a.score);
    const [best, next] = ranked;
    if (best.score >= 2 && best.score > (next?.score ?? -1)) {
      putKey(index, best.account, qr.accounts.length);
      return;
    }
    const unusable = qr.accounts.filter((account) => !account.uri);
    setPicker({ index, qr: { ...qr, accounts: [...ranked.map((row) => row.account), ...unusable] } });
  };

  const applyQrImage = async (index: number, file: Blob) => {
    try {
      applyQrText(index, await readQrImage(file));
    } catch (error) {
      message.error(error instanceof Error ? error.message : t("couldNotReadThatImage"));
    }
  };

  const applyCameraQr = (text: string) => {
    if (!scanner) return;
    const { index } = scanner;
    setScanner(null);
    try {
      applyQrText(index, text);
    } catch (error) {
      message.error(error instanceof Error ? error.message : t("couldNotReadThatQr"));
    }
  };

  const pasteQr = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    const image = [...event.clipboardData.files].find((file) => file.type.startsWith("image/"));
    if (!image) return;
    event.preventDefault();
    applyQrImage(index, image);
  };

  const applyCodesFile = async (index: number, file: File) => {
    try {
      if (file.size > 100_000) throw new Error(t("thatFileIsTooLarge"));
      const text = await file.text();
      const codes = parseRecoveryCodes(text);
      if (!codes.length) throw new Error(t("noRecoveryCodesFoundIn"));
      updateField(index, "value", normalizeRecoveryCodes(text));
      toggleShown(index, true);
      message.success(t("recoveryCodesLoaded", { total: codes.length }));
    } catch (error) {
      message.error(error instanceof Error ? error.message : t("couldNotReadThatFile"));
    }
  };

  const hasTotpField = fields.some((field) => isTotpLabel(field.label));
  const hasRecoveryField = fields.some((field) => isRecoveryLabel(field.label));

  const toggleShown = (index: number, visible: boolean) =>
    setShown((current) => {
      const next = new Set(current);
      if (visible) next.add(index);
      else next.delete(index);
      return next;
    });

  const canChooseCollection = !note || !!note.isOwner;
  // In a company's vault every collection listed belongs to that company.
  const owned = collections.map((collection) => ({
    ...collection,
    companyId: collection.companyId ?? company?.id ?? null,
  }));
  const companyOf = (id: number) =>
    owned.find((collection) => collection.id === id)?.companyId ??
    note?.collections?.find((item) => item.id === id)?.companyId ??
    null;
  // The company this item belongs to now (null = personal).
  const currentCompanyId =
    note?.companyId ?? note?.collections?.find((item) => item.companyId)?.companyId ?? note?.collection?.companyId ?? null;
  const picked = (Form.useWatch("collectionIds", form) as number[] | undefined) || [];
  // Once a company collection is chosen, only that company's collections stay selectable.
  const lockedCompanyId = picked.map(companyOf).find((id) => id) ?? null;
  const collectionOptions = owned
    .filter(
      (collection) =>
        collection.permission === "owner" ||
        collection.permission === "edit" ||
        note?.collections?.some((item) => item.id === collection.id) ||
        collection.id === note?.collectionId
    )
    .map((collection) => ({
      value: collection.id,
      label: collection.name,
      disabled: !!lockedCompanyId && collection.companyId !== lockedCompanyId && !picked.includes(collection.id),
    }));
  // A blocked change: the server's wording, and a way to keep a personal copy.
  const offerCopy = (text: string, payload: Record<string, unknown>) =>
    Modal.confirm({
      title: t("thisCantBeSavedHere"),
      content: text,
      okText: t("copyToMyPersonalVault"),
      cancelText: t("close"),
      onOk: async () => {
        try {
          // A new personal item from the opened data: no collections.
          onSaved(await createNote(personalCopy(payload) as Partial<Note>), { copied: true });
        } catch {
          // The axios interceptor reports the error.
        }
      },
    });

  const save = async () => {
    let values;
    try {
      values = await form.validateFields();
    } catch {
      return;
    }
    const payload: Record<string, unknown> = {
      ...values,
      content: {
        mainContent: values.content || "",
        customFields: fields,
        // Which stored passkeys to keep, by id. Left out when the item never had any.
        ...(note && notePasskeys(note).length
          ? { passkeys: passkeys.map(({ credentialId }) => ({ credentialId })) }
          : {}),
      },
    };
    if (canChooseCollection) payload.collectionIds = values.collectionIds || [];
    else delete payload.collectionIds;

    if (canChooseCollection) {
      const ids = (payload.collectionIds as number[]) || [];
      const change = ownershipChange(
        currentCompanyId,
        ids.map((id) => ({ id, companyId: companyOf(id) }))
      );
      if (change !== "none" && change !== "to_company") {
        offerCopy(OWNERSHIP_MESSAGES[change], payload);
        return;
      }
      // A new item in a company collection is a work item: saved without a personal key copy.
      if (!note && (change === "to_company" || lockedCompanyId)) payload.work = true;
    }

    // In a company's vault the company must be known: it decides whether a creator key copy is sent.
    if (requireCollection && !company) {
      message.error(t("theCompanyHasntLoadedYet"));
      return;
    }

    setSaving(true);
    try {
      const saved = note ? await updateNote(note.id, payload) : await createNote(payload);
      // A company item got a new password: its open offboarding tasks are done.
      if (note && currentCompanyId && secretChanged(noteFields(note), fields)) {
        fetcherPost(`/api/notes/${note.id}/events`, { action: "password_changed" })
          .then((result: { tasksDone?: number }) => {
            if (result?.tasksDone) message.success(t("offboardingChangeThisPasswordMarked"));
          })
          .catch(() => undefined);
      }
      onSaved(saved);
    } catch (error: any) {
      // The axios interceptor reports the error; an ownership refusal also offers a copy.
      const refused = ownershipMessage(error);
      if (refused) offerCopy(refused, payload);
    } finally {
      setSaving(false);
    }
  };

  const brand = cardBrandFromFields(fields);
  const amex = isAmexBrand(brand);
  const preview = useMemo(
    () => ({ title: title || "", category, content: { customFields: fields } }),
    [title, category, fields]
  );

  return (
    <Form
      form={form}
      layout="vertical"
      className="detail-body editor"
      requiredMark={false}
      onKeyDown={(event) => {
        if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
          event.preventDefault();
          save();
        }
      }}
      initialValues={{ category: "note", isFavorite: false, tags: [] }}
    >
      <div className="detail-head">
        <ItemIcon note={preview} size="lg" />
        <div className="detail-title">
          <Form.Item
            name="title"
            rules={[{ required: true, message: t("giveItAName") }]}
            style={{ marginBottom: 0 }}
          >
            <Input
              autoFocus={!note}
              className="title-input display-font"
              placeholder={t("name2", { value: categoryLabel(category) })}
              aria-label={t("name")}
            />
          </Form.Item>
        </div>
        <div className="detail-actions">
          <Button onClick={onCancel}>{t("cancel")}</Button>
          <Tooltip title={t("ctrlEnter")}>
            <Button type="primary" loading={saving} onClick={save}>
              {note ? t("save") : t("create")}
            </Button>
          </Tooltip>
        </div>
      </div>

      <div className="editor-row">
        <Form.Item name="category" label={t("category")}>
          <Select
            onChange={changeCategory}
            options={CATEGORY_ORDER.map((key) => ({ value: key, label: categoryLabel(key) }))}
          />
        </Form.Item>
        <Form.Item
          name="collectionIds"
          label={t("collections")}
          rules={
            requireCollection
              ? [
                  {
                    validator: (_, value) =>
                      Array.isArray(value) && value.length
                        ? Promise.resolve()
                        : Promise.reject(new Error(t("chooseACollection"))),
                  },
                ]
              : undefined
          }
        >
          <Select
            mode="multiple"
            allowClear
            placeholder={t("noCollection")}
            disabled={!canChooseCollection}
            options={collectionOptions}
          />
        </Form.Item>
      </div>

      <section className="fields-card" aria-label={t("fields")}>
        {fields.map((field, index) => {
          const kind = cardFieldKind(field.label);
          const secret = isSecretField(field.label);
          const totp = isTotpLabel(field.label);
          const recovery = isRecoveryLabel(field.label);
          const value = formatCardField(field.label, field.value, "", brand);
          const onValue = (next: string) =>
            updateField(index, "value", formatCardField(field.label, next, field.value, brand));
          return (
            <div
              key={index}
              className={`field-row is-editing${
                totp || recovery || (passwordRule && isPasswordField(field.label)) ? " has-hint" : ""
              }`}
            >
              <Input
                className="field-label-input"
                placeholder={t("fieldName")}
                aria-label={t("fieldName2", { value: index + 1 })}
                // Standard names read in the person's language until they click in to rename.
                value={namingField === index ? field.label : fieldLabel(field.label)}
                variant="borderless"
                onFocus={() => setNamingField(index)}
                onBlur={() => setNamingField(null)}
                onChange={(event) => updateField(index, "label", event.target.value)}
              />
              <div className="field-value-input">
                {kind === "brand" ? (
                  <Select
                    placeholder={t("brand")}
                    aria-label={fieldLabel(field.label) || t("brand")}
                    value={field.value || undefined}
                    style={{ width: "100%" }}
                    options={(field.value &&
                    !CARD_BRANDS.includes(field.value as (typeof CARD_BRANDS)[number])
                      ? [field.value, ...CARD_BRANDS]
                      : [...CARD_BRANDS]
                    ).map((item) => ({ value: item, label: item }))}
                    onChange={setBrand}
                  />
                ) : kind === "currency" ? (
                  <Select
                    showSearch
                    allowClear
                    placeholder={t("currency")}
                    aria-label={fieldLabel(field.label) || t("currency")}
                    value={field.value || undefined}
                    style={{ width: "100%" }}
                    options={(field.value &&
                    !CARD_CURRENCIES.includes(field.value as (typeof CARD_CURRENCIES)[number])
                      ? [field.value, ...CARD_CURRENCIES]
                      : [...CARD_CURRENCIES]
                    ).map((item) => ({ value: item, label: item }))}
                    onChange={(next) => updateField(index, "value", next || "")}
                  />
                ) : recovery && field.value && !shown.has(index) ? (
                  <Input
                    readOnly
                    className="mono recovery-masked"
                    aria-label={t("hiddenClickToShow", { value: fieldLabel(field.label) || t("recoveryCodes") })}
                    value={"•".repeat(16)}
                    onClick={() => toggleShown(index, true)}
                  />
                ) : recovery ? (
                  <TextArea
                    className="mono"
                    aria-label={fieldLabel(field.label) || t("field", { value: index + 1 })}
                    placeholder={t("oneCodePerLine")}
                    autoSize={{ minRows: 3, maxRows: 10 }}
                    autoComplete="off"
                    spellCheck={false}
                    value={field.value}
                    onChange={(event) => updateField(index, "value", event.target.value)}
                    onBlur={() => updateField(index, "value", normalizeRecoveryCodes(field.value))}
                  />
                ) : secret ? (
                  <Input.Password
                    className="mono"
                    aria-label={fieldLabel(field.label) || t("field", { value: index + 1 })}
                    placeholder={
                      kind === "cvv"
                        ? cvvPlaceholder(brand)
                        : totp
                          ? t("keyOrOtpauthLink")
                          : t("value")
                    }
                    inputMode={kind === "cvv" ? "numeric" : undefined}
                    maxLength={kind === "cvv" ? (amex ? 4 : 3) : undefined}
                    autoComplete="off"
                    spellCheck={false}
                    value={value}
                    visibilityToggle={{
                      visible: shown.has(index),
                      onVisibleChange: (visible) => toggleShown(index, visible),
                    }}
                    onChange={(event) => onValue(event.target.value)}
                    onPaste={totp ? (event) => pasteQr(index, event) : undefined}
                  />
                ) : (
                  <Input
                    className={kind ? "mono" : undefined}
                    aria-label={fieldLabel(field.label) || t("field", { value: index + 1 })}
                    placeholder={
                      kind === "number"
                        ? cardNumberPlaceholder(brand)
                        : kind === "expires"
                          ? t("mmYy")
                          : t("value")
                    }
                    inputMode={kind ? "numeric" : undefined}
                    maxLength={kind === "number" ? (amex ? 17 : 19) : kind === "expires" ? 5 : undefined}
                    value={value}
                    onChange={(event) => onValue(event.target.value)}
                  />
                )}
                {totp && <TotpHint value={field.value} />}
                {recovery && <RecoveryHint value={field.value} />}
                {passwordRule && isPasswordField(field.label) && (
                  <span
                    className={`field-hint${
                      field.value && field.value.length < passwordRule.length ? " is-error" : ""
                    }`}
                  >
                    {t("atLeastCharactersRule", { total: passwordRule.length, company: passwordRule.company })}
                    {field.value ? t("now", { total: field.value.length }) : ""}
                  </span>
                )}
              </div>
              <div className="field-actions">
                {recovery && (
                  <>
                    <Tooltip title={t("loadFromATxtFile")}>
                      <Button
                        type="text"
                        className="icon-btn"
                        aria-label={t("loadRecoveryCodesFromA")}
                        icon={<FileTextOutlined />}
                        onClick={() => {
                          codesTarget.current = index;
                          codesInput.current?.click();
                        }}
                      />
                    </Tooltip>
                    {!!field.value && (
                      <Tooltip title={shown.has(index) ? t("hideCodes") : t("showCodes")}>
                        <Button
                          type="text"
                          className="icon-btn"
                          aria-label={shown.has(index) ? t("hideCodes") : t("showCodes")}
                          icon={shown.has(index) ? <EyeInvisibleOutlined /> : <EyeOutlined />}
                          onClick={() => toggleShown(index, !shown.has(index))}
                        />
                      </Tooltip>
                    )}
                  </>
                )}
                {totp && (
                  <Dropdown
                    trigger={["click"]}
                    menu={{
                      items: [
                        { key: "image", icon: <PictureOutlined />, label: t("fromAnImageOrScreenshot") },
                        ...(canUseCamera()
                          ? [{ key: "camera", icon: <CameraOutlined />, label: t("withTheCamera") }]
                          : []),
                        ...(canShareScreen()
                          ? [{ key: "screen", icon: <DesktopOutlined />, label: t("fromTheScreen") }]
                          : []),
                      ],
                      onClick: ({ key }) => {
                        if (key === "image") {
                          qrTarget.current = index;
                          qrInput.current?.click();
                        } else {
                          setScanner({ index, source: key === "screen" ? "screen" : "camera" });
                        }
                      },
                    }}
                  >
                    <Tooltip title={t("scanTheQrCode")}>
                      <Button
                        type="text"
                        className="icon-btn"
                        aria-label={t("scanTheQrCode")}
                        icon={<ScanOutlined />}
                      />
                    </Tooltip>
                  </Dropdown>
                )}
                {isPasswordField(field.label) && (
                  <Tooltip title={t("generateAStrongPassword")}>
                    <Button
                      type="text"
                      className="icon-btn"
                      aria-label={t("generateAStrongPassword")}
                      icon={<SyncOutlined />}
                      onClick={() => {
                        updateField(index, "value", generatePassword());
                        toggleShown(index, true);
                      }}
                    />
                  </Tooltip>
                )}
                <Tooltip title={t("removeField")}>
                  <Button
                    type="text"
                    className="icon-btn"
                    aria-label={t("remove2", { value: field.label || "field" })}
                    icon={<DeleteOutlined />}
                    onClick={() => setFields((current) => current.filter((_, at) => at !== index))}
                  />
                </Tooltip>
              </div>
            </div>
          );
        })}
        <div className="field-add-row">
          <button
            type="button"
            className="field-add"
            onClick={() => setFields((current) => [...current, { label: "", value: "" }])}
          >
            <PlusOutlined />{" "}{t("addField")}
          </button>
          {category === "password" && !hasTotpField && (
            <button
              type="button"
              className="field-add"
              onClick={() =>
                setFields((current) => [...current, { label: TOTP_FIELD_LABEL, value: "" }])
              }
            >
              <PlusOutlined />{" "}{t("authenticatorKey")}
            </button>
          )}
          {category === "password" && !hasRecoveryField && (
            <button
              type="button"
              className="field-add"
              onClick={() => {
                setFields((current) => [...current, { label: RECOVERY_FIELD_LABEL, value: "" }]);
                toggleShown(fields.length, true);
              }}
            >
              <PlusOutlined />{" "}{t("recoveryCodes")}
            </button>
          )}
        </div>
        <input
          ref={qrInput}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            const index = qrTarget.current;
            event.target.value = "";
            if (file && index !== null) applyQrImage(index, file);
          }}
        />
        <QrCameraModal
          open={!!scanner}
          source={scanner?.source}
          title={scanner?.source === "screen" ? t("scanTheQrCodeOn") : t("scanTheAuthenticatorQrCode")}
          onResult={applyCameraQr}
          onClose={() => setScanner(null)}
        />
        <Modal
          open={!!picker}
          title={t("whichAccountGoesInThis")}
          footer={null}
          width={480}
          onCancel={() => setPicker(null)}
          destroyOnHidden
          className="auth-import-modal key-picker-modal"
        >
          {picker && (
            <>
              <p className="auth-import-hint">
                {t("thisQrCodeHoldsAccounts", { total: picker.qr.accounts.length })}
                {picker.qr.part
                  ? t("itsPartOfOfThe", { index: picker.qr.part.index, size: picker.qr.part.size })
                  : ""}
              </p>
              <ul className="auth-import-list key-picker-list">
                {picker.qr.accounts.map((account, at) => (
                  <li key={`${account.uri}:${at}`} className={account.uri ? undefined : "is-disabled"}>
                    <button
                      type="button"
                      disabled={!account.uri}
                      onClick={() => {
                        putKey(picker.index, account, picker.qr.accounts.length);
                        setPicker(null);
                      }}
                    >
                      <ItemIcon
                        size="sm"
                        note={{ title: account.issuer || account.name, category: "password", content: {} }}
                      />
                      <span className="auth-import-account">
                        <strong>{account.issuer || t("noSiteName")}</strong>
                        <small>{account.problem || account.name}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Modal>
        <input
          ref={codesInput}
          type="file"
          accept=".txt,text/plain"
          style={{ display: "none" }}
          aria-hidden="true"
          tabIndex={-1}
          onChange={(event) => {
            const file = event.target.files?.[0];
            const index = codesTarget.current;
            event.target.value = "";
            if (file && index !== null) applyCodesFile(index, file);
          }}
        />
      </section>

      {passkeys.length > 0 && (
        <section className="fields-card passkeys-card" aria-label={t("passkeys")}>
          {passkeys.map((passkey) => (
            <div key={passkey.credentialId} className="passkey-row">
              <span className="passkey-icon" aria-hidden="true">
                <KeyOutlined />
              </span>
              <div className="passkey-text">
                <strong>{t("passkeyFor", { rpId: passkey.rpId })}</strong>
                <span>{passkey.userDisplayName || passkey.userName || t("noAccountName")}</span>
              </div>
              <Tooltip title={t("removesItFrom2keevoWhen")}>
                <Button
                  type="text"
                  className="icon-btn"
                  aria-label={t("removePasskeyFor", { rpId: passkey.rpId })}
                  icon={<DeleteOutlined />}
                  onClick={() =>
                    setPasskeys((current) =>
                      current.filter((item) => item.credentialId !== passkey.credentialId)
                    )
                  }
                />
              </Tooltip>
            </div>
          ))}
        </section>
      )}

      <Form.Item
        name="content"
        label={fields.length ? t("notes") : t("content")}
        rules={fields.length ? [] : [{ required: true, message: t("writeSomething") }]}
      >
        <TextArea
          autoSize={{ minRows: 3, maxRows: 14 }}
          placeholder={fields.length ? t("anythingElseWorthKeepingOptional") : t("writeYourNote")}
        />
      </Form.Item>

      <Form.Item name="tags" label={t("tags")}>
        <Select mode="tags" placeholder={t("addTagsThenPressEnter")} />
      </Form.Item>

      <div className="editor-switches">
        <Form.Item name="isFavorite" valuePropName="checked" label={t("favorite")}>
          <Switch />
        </Form.Item>
      </div>
    </Form>
  );
};

export default NoteEditor;
