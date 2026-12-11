import {
  ApartmentOutlined,
  AppstoreOutlined,
  CloudSyncOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  FileAddOutlined,
  FolderOutlined,
  LogoutOutlined,
  KeyOutlined,
  SafetyOutlined,
  MoreOutlined,
  NumberOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShareAltOutlined,
  StarOutlined,
  TeamOutlined,
  UploadOutlined,
  UsergroupAddOutlined,
} from "@ant-design/icons";
import { Dropdown, Modal, Tooltip, message } from "antd";
import { fetcherPost } from "../../configs/axios";
import { useRef, useState, type ReactNode } from "react";
import useVaultNav from "../../hooks/useVaultNav";
import CollectionDialogs, { confirmDeleteCollection } from "../../pages/notes/CollectionDialogs";
import { useCompanyStore } from "../../store/companyStore";
import { CollectionItem, useNoteStore } from "../../store/noteStore";
import { useVaultStore } from "../../store/vaultStore";
import { useBillingStore } from "../../store/billingStore";
import { CATEGORY_ORDER, categoryClass, categoryKey, categoryPlural } from "../../utils/noteCategory";
import { healthIssues } from "../../utils/noteFields";
import { managesAnyVault, companyCollectionActions } from "../../utils/companyCollections";
import VaultSwitcher from "./VaultSwitcher";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "shell");

const TAG_PREVIEW = 6;

const NavItem = ({
  active,
  icon,
  label,
  count,
  countTone,
  tag,
  onClick,
}: {
  active?: boolean;
  icon: ReactNode;
  label: string;
  count?: number;
  countTone?: "warn";
  tag?: ReactNode;
  onClick: () => void;
}) => (
  <button
    type="button"
    className={active ? "nav-item is-active" : "nav-item"}
    aria-current={active ? "page" : undefined}
    onClick={onClick}
  >
    <span className="nav-icon">{icon}</span>
    <span className="nav-label">{label}</span>
    {count !== undefined && count > 0 && (
      <span className={countTone ? `nav-count ${countTone}` : "nav-count"}>{count}</span>
    )}
    {tag}
  </button>
);

const Heading = ({ children, action }: { children: ReactNode; action?: ReactNode }) => (
  <div className="nav-heading">
    <span>{children}</span>
    {action}
  </div>
);

const VaultSidebar = ({ companyId }: { companyId: number | null }) => {
  const nav = useVaultNav();
  const healthIncluded = useBillingStore((state) => state.billing?.limits.passwordHealth ?? true);
  const openUpgrade = useBillingStore((state) => state.openUpgrade);
  const { summary, collections, refresh, bumpList, setImportOpen, setAuthenticatorImportOpen } =
    useVaultStore();
  const { exportNotes, importNotes } = useNoteStore();
  const company = useCompanyStore((state) =>
    state.companies.find((item) => item.id === companyId)
  );
  const canManage =
    !!company &&
    company.memberStatus === "active" &&
    company.status !== "suspended" &&
    (company.role === "owner" || company.role === "admin");
  const inCompany = !!company && company.memberStatus === "active" && company.status !== "suspended";
  const [dialog, setDialog] = useState<{
    mode: "create" | "rename" | "add" | "share";
    collection: CollectionItem | null;
  } | null>(null);
  const [allTags, setAllTags] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  const noFilter = !nav.category && !nav.collection && !nav.tag && !nav.tab;
  const count = (test: (note: (typeof summary)[number]) => boolean) => summary.filter(test).length;

  const categories = CATEGORY_ORDER.map((key) => ({
    key,
    count: count((note) => categoryKey(note.category) === key),
  })).filter((item) => item.count > 0 || nav.category === item.key);

  const tags = Array.from(new Set(summary.flatMap((note) => note.tags || []))).sort((a, b) =>
    a.localeCompare(b)
  );
  const shownTags = allTags ? tags : tags.slice(0, TAG_PREVIEW);
  const flagged = count((note) => healthIssues(note).length > 0);

  const changed = () => {
    refresh();
    bumpList();
  };

  // Deleting a collection drops its sharing for good, so this one asks first.
  const removeCollection = (collection: CollectionItem) =>
    confirmDeleteCollection({
      collection,
      inCompany: !!companyId,
      onDeleted: () => {
        if (nav.collection === String(collection.id)) nav.go();
        changed();
      },
    });

  // A collection someone shared with you: stop seeing it and all its items.
  const leaveCollection = (collection: CollectionItem) => {
    Modal.confirm({
      title: t("leave", { name: collection.name }),
      content:
        t("youStopSeeingThisCollection"),
      okText: t("leaveCollection"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await fetcherPost(`/api/collections/${collection.id}/leave`, {});
          if (nav.collection === String(collection.id)) nav.go();
          changed();
          message.success(t("youLeft", { name: collection.name }));
        } catch (error: any) {
          message.error(error?.message || t("couldNotLeaveTheCollection"));
        }
      },
    });
  };

  const handleExport = async () => {
    try {
      const backup = await exportNotes();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `notes-backup-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
      if (backup.skipped) {
        message.warning(
          t("exportedNotesSkippedThatCould", { total: backup.notes.length, skipped: backup.skipped })
        );
      } else {
        message.success(t("exportedNotes", { total: backup.notes.length }));
      }
    } catch (error: any) {
      message.error(error?.message || t("failedToExportNotes"));
    }
  };

  const handleImport = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      const notes = Array.isArray(parsed) ? parsed : parsed?.notes;
      if (!Array.isArray(notes) || notes.length === 0) {
        message.error(t("thatFileHasNoNotes"));
        return;
      }
      const result = await importNotes(notes);
      changed();
      if (result.failed?.length) {
        message.warning(t("importedCouldNotBeImported", { imported: result.imported, total: result.failed.length }));
      } else {
        message.success(t("importedNotes", { imported: result.imported }));
      }
    } catch (error: any) {
      message.error(error?.message || t("failedToImportNotes"));
    }
  };

  // A company collection: editors can bring their own items in (they move into the company);
  // owners and admins can also rename or delete it.
  const companyCollectionMenu = (collection: CollectionItem) => {
    const actions = companyCollectionActions(collection.permission, { inCompany, canManage });
    return [
      ...(actions.includes("add")
        ? [{ key: "add", icon: <FileAddOutlined />, label: t("addMyItems"), onClick: () => setDialog({ mode: "add", collection }) }]
        : []),
      ...(actions.includes("rename")
        ? [{ key: "rename", icon: <EditOutlined />, label: t("rename"), onClick: () => setDialog({ mode: "rename", collection }) }]
        : []),
      ...(actions.includes("delete")
        ? [
            { type: "divider" as const },
            {
              key: "delete",
              icon: <DeleteOutlined />,
              label: t("delete"),
              danger: true,
              onClick: () => removeCollection(collection),
            },
          ]
        : []),
    ];
  };

  const collectionMenu = (collection: CollectionItem) => {
    const canEdit = collection.permission === "owner" || collection.permission === "edit";
    return [
      ...(canEdit
        ? [{ key: "add", icon: <FileAddOutlined />, label: t("addNotes"), onClick: () => setDialog({ mode: "add", collection }) }]
        : []),
      ...(collection.isOwner
        ? [
            { key: "share", icon: <ShareAltOutlined />, label: t("share"), onClick: () => setDialog({ mode: "share", collection }) },
            { key: "rename", icon: <EditOutlined />, label: t("rename"), onClick: () => setDialog({ mode: "rename", collection }) },
            { type: "divider" as const },
            {
              key: "delete",
              icon: <DeleteOutlined />,
              label: t("delete"),
              danger: true,
              onClick: () => removeCollection(collection),
            },
          ]
        : [
            ...(canEdit ? [{ type: "divider" as const }] : []),
            {
              key: "leave",
              icon: <LogoutOutlined />,
              label: t("leaveCollection"),
              danger: true,
              onClick: () => leaveCollection(collection),
            },
          ]),
    ];
  };

  return (
    <div className="sidebar-inner">
      <VaultSwitcher companyId={companyId} />

      <nav className="side-nav" aria-label={t("vault")}>
        <NavItem
          active={nav.view === "all" && noFilter}
          icon={<AppstoreOutlined />}
          label={t("allItems")}
          count={summary.length}
          onClick={() => nav.go()}
        />
        <NavItem
          active={nav.view === "favorites" && noFilter}
          icon={<StarOutlined />}
          label={t("favorites")}
          count={count((note) => note.isFavorite)}
          onClick={() => nav.go({ favorites: "true" })}
        />
        {!companyId && (
          <NavItem
            active={nav.view === "shared" && noFilter}
            icon={<UsergroupAddOutlined />}
            label={t("sharedWithMe")}
            count={count((note) => !!note.isShared)}
            onClick={() => nav.go({ shared: "true" })}
          />
        )}

        {categories.length > 0 && <Heading>{t("categories")}</Heading>}
        {categories.map((item) => (
          <NavItem
            key={item.key}
            active={nav.category === item.key && nav.view === "all"}
            icon={<span className={`nav-dot ${categoryClass(item.key)}`} />}
            label={categoryPlural(item.key)}
            count={item.count}
            onClick={() => nav.go({ category: item.key })}
          />
        ))}

        <Heading
          action={
            !companyId ? (
              <Tooltip title={t("newCollection")}>
                <button
                  type="button"
                  className="nav-heading-action"
                  aria-label={t("newCollection")}
                  onClick={() => setDialog({ mode: "create", collection: null })}
                >
                  <PlusOutlined />
                </button>
              </Tooltip>
            ) : undefined
          }
        >
          {t("collections")}
        </Heading>
        {collections.length === 0 && (
          <p className="nav-empty">
            {companyId ? t("nothingSharedWithYouYet") : t("groupItemsThenShareA")}
          </p>
        )}
        {collections.map((collection) => {
          const menu = companyId ? companyCollectionMenu(collection) : collectionMenu(collection);
          return (
            <div key={collection.id} className="nav-row">
              <NavItem
                active={nav.collection === String(collection.id)}
                icon={collection.isOwner || companyId ? <FolderOutlined /> : <TeamOutlined />}
                label={collection.name}
                count={collection.noteCount}
                onClick={() => nav.go({ collection: String(collection.id) })}
              />
              {menu.length > 0 && (
                <Dropdown trigger={["click"]} menu={{ items: menu }} placement="bottomRight">
                  <button type="button" className="nav-row-more" aria-label={t("options", { name: collection.name })}>
                    <MoreOutlined />
                  </button>
                </Dropdown>
              )}
            </div>
          );
        })}

        {tags.length > 0 && <Heading>{t("tags")}</Heading>}
        {shownTags.map((tag) => (
          <NavItem
            key={tag}
            active={nav.tag === tag}
            icon={<NumberOutlined />}
            label={tag}
            onClick={() => nav.go({ tag })}
          />
        ))}
        {tags.length > TAG_PREVIEW && (
          <button type="button" className="nav-more" onClick={() => setAllTags((value) => !value)}>
            {allTags ? t("showFewer") : t("showAll", { total: tags.length })}
          </button>
        )}

        {!canManage && inCompany && managesAnyVault(collections) && (
          <>
            <Heading>{t("team")}</Heading>
            <NavItem
              active={nav.tab === "collections"}
              icon={<FolderOutlined />}
              label={t("vaultsIManage")}
              onClick={() => nav.go({ tab: "collections" })}
            />
          </>
        )}
        {canManage && (
          <>
            <Heading>{t("team")}</Heading>
            <NavItem
              active={nav.tab === "collections"}
              icon={<FolderOutlined />}
              label={t("manageCollections")}
              onClick={() => nav.go({ tab: "collections" })}
            />
            <NavItem
              active={nav.tab === "members"}
              icon={<TeamOutlined />}
              label={t("members")}
              onClick={() => nav.go({ tab: "members" })}
            />
            <NavItem
              active={nav.tab === "groups"}
              icon={<ApartmentOutlined />}
              label={t("groups")}
              onClick={() => nav.go({ tab: "groups" })}
            />
            <NavItem
              active={nav.tab === "settings"}
              icon={<SettingOutlined />}
              label={t("settings")}
              onClick={() => nav.go({ tab: "settings" })}
            />
          </>
        )}

        {!canManage && inCompany && (
          <>
            <Heading>{t("team")}</Heading>
            <NavItem
              active={nav.tab === "groups"}
              icon={<ApartmentOutlined />}
              label={t("groups")}
              onClick={() => nav.go({ tab: "groups" })}
            />
          </>
        )}

        {!companyId && (
          <>
            <Heading>{t("vault")}</Heading>
            <NavItem
              active={nav.view === "health"}
              icon={<SafetyCertificateOutlined />}
              label={t("securityHealth")}
              count={healthIncluded ? flagged : undefined}
              countTone="warn"
              tag={healthIncluded ? undefined : <span className="premium-tag">{t("premium")}</span>}
              onClick={() =>
                healthIncluded
                  ? nav.go({ health: "1" })
                  : openUpgrade({
                      message: t("thePasswordHealthReportFinds"),
                      feature: "passwordHealth",
                      plan: "premium",
                    })
              }
            />
            <NavItem
              active={nav.view === "trash"}
              icon={<DeleteOutlined />}
              label={t("trash")}
              onClick={() => nav.go({ trash: "true" })}
            />
            <input
              ref={importRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) handleImport(file);
              }}
            />
            <Dropdown
              trigger={["click"]}
              placement="topLeft"
              overlayClassName="backup-dropdown"
              menu={{
                items: [
                  {
                    key: "import-passwords",
                    label: (
                      <span className="backup-option">
                        <span className="backup-icon passwords">
                          <KeyOutlined />
                        </span>
                        <span className="backup-copy">
                          <strong>{t("importPasswords")}</strong>
                          <small>{t("fromGoogleChromeFirefox1password")}</small>
                        </span>
                      </span>
                    ),
                    onClick: () => setImportOpen(true),
                  },
                  {
                    key: "import-authenticator",
                    label: (
                      <span className="backup-option">
                        <span className="backup-icon authenticator">
                          <SafetyOutlined />
                        </span>
                        <span className="backup-copy">
                          <strong>{t("importAuthenticatorCodes")}</strong>
                          <small>{t("fromGoogleAuthenticator")}</small>
                        </span>
                      </span>
                    ),
                    onClick: () => setAuthenticatorImportOpen(true),
                  },
                  { type: "divider" },
                  {
                    key: "export",
                    label: (
                      <span className="backup-option">
                        <span className="backup-icon export">
                          <DownloadOutlined />
                        </span>
                        <span className="backup-copy">
                          <strong>{t("exportNotes")}</strong>
                          <small>{t("downloadYourVaultAsA")}</small>
                        </span>
                      </span>
                    ),
                    onClick: handleExport,
                  },
                  {
                    key: "import",
                    label: (
                      <span className="backup-option">
                        <span className="backup-icon import">
                          <UploadOutlined />
                        </span>
                        <span className="backup-copy">
                          <strong>{t("importNotes")}</strong>
                          <small>{t("addNotesFromA2keevo")}</small>
                        </span>
                      </span>
                    ),
                    onClick: () => importRef.current?.click(),
                  },
                ],
              }}
            >
              <button type="button" className="nav-item">
                <span className="nav-icon">
                  <CloudSyncOutlined />
                </span>
                <span className="nav-label">{t("importExport")}</span>
              </button>
            </Dropdown>
          </>
        )}
      </nav>

      <CollectionDialogs
        mode={dialog?.mode || null}
        collection={dialog?.collection}
        companyName={companyId ? company?.name || null : null}
        companyId={companyId}
        onClose={() => setDialog(null)}
        onChanged={changed}
      />
    </div>
  );
};

export default VaultSidebar;
