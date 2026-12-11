import {
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  FileAddOutlined,
  FolderOutlined,
  HistoryOutlined,
  MoreOutlined,
  PlusOutlined,
  ShareAltOutlined,
  TeamOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { Button, Checkbox, Drawer, Dropdown, Empty, Input, Modal, Select, Space, Spin, Tag, Tooltip, Typography, message } from "antd";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import ActivityList from "../../components/activity/ActivityList";
import axios from "../../configs/axios";
import NotesPage from "../notes/NotesPage";
import CollectionDialogs, { confirmDeleteCollection } from "../notes/CollectionDialogs";
import CompanyPoliciesSection from "./CompanyPoliciesSection";
import GroupsPanel from "./GroupsPanel";
import OffboardingPanel from "./OffboardingPanel";
import VaultRecoverySection from "./VaultRecoverySection";
import { useNoteStore } from "../../store/noteStore";
import { useCompanyStore } from "../../store/companyStore";
import { useVaultStore } from "../../store/vaultStore";
import { knownTitle } from "../../utils/itemTitles";
import { collectionName, openCollectionNames, runKeyTasks } from "../../utils/vaultItems";
import { vaultAccessLabel } from "./vaultAccessLabel";
import { companyCollectionActions, managesAnyVault } from "../../utils/companyCollections";
import "./CompanyPage.scss";
import i18n from "../../i18n";
import { plural } from "../../i18n/count";

import { permissionShort } from "./permissionText";
const t = i18n.getFixedT(null, "company");

interface MemberRow {
  id: number;
  userId?: number | null;
  email: string;
  role: "owner" | "admin" | "member";
  status: "invited" | "active" | "suspended" | "removed";
  expiresAt?: string | null;
  /** Has end-to-end encryption on (can receive vault keys). */
  e2eEnabled?: boolean;
}

interface MemberAccess {
  collections: { id: number; name: string; permission: string }[];
  secretsAccessed: { noteId: number; title: string; count: number; lastAt: string }[];
}

// Shown before removing someone: what they could open, so it can be rotated.
const MemberAccessSummary = ({ access }: { access: MemberAccess | null }) => {
  if (!access) {
    return (
      <div className="member-access">
        <p>{t("theyLoseAccessToThe")}</p>
        <p>{t("accessStopsNowAnythingThey")}</p>
      </div>
    );
  }
  const { collections, secretsAccessed } = access;
  return (
    <div className="member-access">
      <p>{t("theyLoseAccessToThe")}</p>
      <p>{t("accessStopsNowAnythingThey")}</p>
      {collections.length > 0 && (
        <>
          <strong>{t("collectionsTheyCouldOpen")}</strong>
          <ul>
            {collections.map((collection) => (
              <li key={collection.id}>
                {collectionName(collection.id, collection.name)}{" "}
                <span>({collection.permission === "edit" ? t("canEdit") : t("canView")})</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {secretsAccessed.length > 0 ? (
        <>
          <strong>{t("secretsTheyRevealedOrCopied")}</strong>
          <ul>
            {secretsAccessed.slice(0, 10).map((item) => (
              <li key={item.noteId}>
                {item.title || knownTitle(item.noteId) || t("anItem")} <span>({item.count}×)</span>
              </li>
            ))}
          </ul>
          <p className="member-access-hint">
            {t("considerChangingThesePasswordsAfter")}
          </p>
        </>
      ) : (
        <p className="member-access-hint">{t("noRevealedOrCopiedSecrets")}</p>
      )}
    </div>
  );
};

interface CollectionShareRow {
  userId: number;
  email: string;
  name: string;
  permission: "view" | "edit";
  /** A vault manager: shares it and hands its key to newcomers (ADR-002). */
  manages?: boolean;
  source?: "direct" | "admin_legacy" | "self" | "recovery";
}

const GRANT_SOURCE: Record<string, string> = {
  get admin_legacy() {
    return t("accessAsAdminFromBefore");
  },
  get self() {
    return t("gaveThemselvesAccess");
  },
  get recovery() {
    return t("throughRecovery");
  },
};

interface CollectionGroupRow {
  groupId: number;
  name: string;
  permission: "view" | "edit";
  members: number;
}

export interface CompanyCollection {
  id: number;
  name: string;
  nameLocked?: boolean;
  /** Null when there's no access (ADR-002: owners and admins see every vault, open only granted ones). */
  noteCount: number | null;
  permission: "owner" | "view" | "edit" | null;
  manages?: boolean;
  noManager?: boolean;
  companyShare?: "view" | "edit" | null;
  shares?: CollectionShareRow[];
  groups?: CollectionGroupRow[];
}

// How often the Members list is checked again while an invite is open.
const MEMBERS_RECHECK_MS = 30 * 1000;

const viewerLabel = (collection: CompanyCollection) => {
  if (collection.companyShare) return t("allMembers");
  const count = collection.shares?.length || 0;
  const groups = collection.groups || [];
  const people = plural(count, "person");
  if (!groups.length) return people;
  const groupText = groups.length === 1 ? groups[0].name : t("peopleAndGroups", { count: groups.length });
  return count ? `${groupText} · ${people}` : groupText;
};

const roleLabel = {
  get owner() {
    return t("roleOwner");
  },
  get admin() {
    return t("roleAdmin");
  },
  get member() {
    return t("roleMember");
  },
};

const permissionLabel = (permission: "view" | "edit") => t(permission === "edit" ? "canEdit" : "canView");

const CompanyPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const companyId = Number(id);
  const companies = useCompanyStore((state) => state.companies);
  const loaded = useCompanyStore((state) => state.loaded);
  const load = useCompanyStore((state) => state.load);
  const company = companies.find((item) => item.id === companyId);
  // A suspended company can't be managed (only reopened or exported, from Billing).
  const canManage = company?.status !== "suspended" && (company?.role === "owner" || company?.role === "admin");
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [membersLoading, setMembersLoading] = useState(false);
  const [roleSavingId, setRoleSavingId] = useState<number | null>(null);
  const inviteOpen = useCompanyStore((state) => state.inviteOpen);
  const setInviteOpen = useCompanyStore((state) => state.setInviteOpen);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [saving, setSaving] = useState(false);
  const [companyName, setCompanyName] = useState("");
  const [companyCollections, setCompanyCollections] = useState<CompanyCollection[]>([]);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const [collectionName, setCollectionName] = useState("");
  // Rename or "Add my items" for one company collection (the shared collection dialogs).
  const [collectionDialog, setCollectionDialog] = useState<{
    mode: "rename" | "add";
    collection: CompanyCollection;
  } | null>(null);
  const [sharingCollection, setSharingCollection] = useState<CompanyCollection | null>(null);
  const [accessCollection, setAccessCollection] = useState<CompanyCollection | null>(null);
  const [shareAudience, setShareAudience] = useState<"members" | "all" | "group">("members");
  const [shareGroupId, setShareGroupId] = useState<number | null>(null);
  const [groupOptions, setGroupOptions] = useState<{ value: number; label: string }[]>([]);
  const [sharePermission, setSharePermission] = useState<"view" | "edit">("view");
  const [shareEmails, setShareEmails] = useState<string[]>([]);
  const [shareManages, setShareManages] = useState(false);
  const [userOptions, setUserOptions] = useState<
    { value: string; label: string; name: string; email: string }[]
  >([]);
  const searchUsers = useNoteStore((state) => state.searchUsers);
  const refreshVault = useVaultStore((state) => state.refresh);
  const searchTimer = useRef<number>();
  const [activityActor, setActivityActor] = useState<number | null>(null);
  const requestedTab = searchParams.get("tab") || "notes";
  const inCompany = company?.memberStatus === "active" && company?.status !== "suspended";
  // A vault manager who isn't an admin gets the Collections page for the vaults they manage.
  const sidebarVaults = useVaultStore((state) => state.collections);
  const managesVaults = inCompany && managesAnyVault(sidebarVaults);
  const companyTab =
    canManage && ["collections", "members", "offboarding", "settings", "activity"].includes(requestedTab)
      ? requestedTab
      : inCompany && requestedTab === "groups"
        ? "groups"
        : managesVaults && requestedTab === "collections"
          ? "collections"
          : "notes";
  const requestedShareId = Number(searchParams.get("share")) || null;

  useEffect(() => {
    if (!loaded) load();
  }, [loaded, load]);

  useEffect(() => {
    if (company?.memberStatus === "invited") navigate("/notes");
  }, [company?.memberStatus, navigate]);

  useEffect(() => {
    setInviteOpen(false);
    return () => setInviteOpen(false);
  }, [companyId, setInviteOpen]);

  useEffect(() => {
    setCompanyName(company?.name || "");
  }, [company?.name]);

  // quiet: a background re-check, without the loading state or an error message.
  const loadMembers = async (quiet = false) => {
    if (!canManage) return;
    if (!quiet) setMembersLoading(true);
    try {
      const response = await axios.get(`/api/companies/${companyId}/members`);
      setMembers(response.data || []);
    } catch (error: any) {
      if (!quiet) message.error(error?.message || t("couldNotLoadMembers"));
    } finally {
      if (!quiet) setMembersLoading(false);
    }
  };

  useEffect(() => {
    if (canManage) loadMembers();
    // Reload when the open company or the viewer's role changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, canManage]);

  // Someone still has an open invite: the list is checked again, so an accept
  // (done on their own device) shows here without leaving the page.
  const invitePending = members.some((member) => member.status === "invited");
  useEffect(() => {
    if (!canManage || companyTab !== "members" || !invitePending) return;
    const check = () => {
      if (document.visibilityState === "visible") loadMembers(true);
    };
    const timer = window.setInterval(check, MEMBERS_RECHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, companyTab, invitePending, companyId]);

  // An owner or admin opening the company (or its Members tab): the key work is
  // done now, so people who just joined can open items and keys removed people
  // held are replaced, without waiting for the next sign-in.
  useEffect(() => {
    // Owners/admins, and vault managers (ADR-002: they hand their vaults' keys on).
    if (!canManage && !managesVaults) return;
    if (companyTab !== "notes" && companyTab !== "members" && companyTab !== "collections") return;
    runKeyTasks()
      .then((granted) => {
        if (granted) refreshVault();
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, canManage, managesVaults, companyTab]);

  const loadWorkspace = async () => {
    const collectionResponse = await axios.get(`/api/companies/${companyId}/collections`);
    // Encrypted names are opened here.
    const collections = await openCollectionNames((collectionResponse.data || []) as CompanyCollection[]);
    setCompanyCollections(collections);
    return collections as CompanyCollection[];
  };

  // A collection renamed, deleted or filled here: this list and the sidebar both reload.
  const collectionsChanged = () => {
    loadWorkspace().catch(() => undefined);
    refreshVault();
  };

  // The sidebar's collections changed (renamed or deleted there): reload this list too.
  const vaultCollections = useVaultStore((state) => state.collections);

  useEffect(() => {
    if (company?.memberStatus !== "active") return;
    loadWorkspace().catch(() => {
      setCompanyCollections([]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, company?.memberStatus, companyTab, vaultCollections]);

  useEffect(() => {
    if (companyTab !== "collections" || !requestedShareId) return;
    const collection = companyCollections.find((item) => item.id === requestedShareId);
    if (!collection) return;
    setSharingCollection(collection);
    setShareAudience(collection.companyShare ? "all" : "members");
    setSharePermission(collection.companyShare || "view");
    setShareEmails([]);
    setUserOptions([]);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("share");
        return next;
      },
      { replace: true }
    );
  }, [companyTab, requestedShareId, companyCollections, setSearchParams]);

  const createCollection = async () => {
    const trimmed = collectionName.trim();
    if (!trimmed) {
      message.warning(t("enterACollectionName"));
      return;
    }
    setSaving(true);
    try {
      await axios.post(`/api/companies/${companyId}/collections`, { name: trimmed });
      setCollectionName("");
      setCollectionOpen(false);
      message.success(t("collectionCreated"));
      await loadWorkspace();
      refreshVault();
    } catch (error: any) {
      message.error(error?.message || t("couldNotCreateTheCollection"));
    } finally {
      setSaving(false);
    }
  };

  const searchMembers = (value: string) => {
    window.clearTimeout(searchTimer.current);
    const query = value.trim();
    if (query.length < 2) {
      setUserOptions([]);
      return;
    }
    searchTimer.current = window.setTimeout(async () => {
      try {
        const users = await searchUsers(query, companyId);
        setUserOptions(
          users.map((user) => ({
            value: user.email,
            label: user.email,
            name: user.fullName || user.username,
            email: user.email,
          }))
        );
      } catch {
        setUserOptions([]);
      }
    }, 300);
  };

  // The company's groups, for the share dialog.
  useEffect(() => {
    if (!sharingCollection || !canManage) return;
    axios
      .get(`/api/companies/${companyId}/groups`)
      .then((response) =>
        setGroupOptions((response.data?.groups || []).map((group: { id: number; name: string }) => ({ value: group.id, label: group.name })))
      )
      .catch(() => setGroupOptions([]));
  }, [sharingCollection, canManage, companyId]);

  const shareWithGroup = async () => {
    if (!sharingCollection) return;
    if (!shareGroupId) {
      message.warning(t("chooseAGroup"));
      return;
    }
    setSaving(true);
    try {
      await axios.post(`/api/companies/${companyId}/collections/${sharingCollection.id}/groups`, {
        groupId: shareGroupId,
        permission: sharePermission,
      });
      message.success(t("sharedWithTheGroup"));
      // This browser hands the collection key to the group's members.
      await runKeyTasks().catch(() => undefined);
      await loadWorkspace();
      refreshVault();
      setSharingCollection(null);
      setShareGroupId(null);
    } catch (error: any) {
      message.error(error?.message || t("couldNotShareWithThe"));
    } finally {
      setSaving(false);
    }
  };

  const unshareGroup = async (groupId: number) => {
    if (!sharingCollection) return;
    await axios.delete(`/api/companies/${companyId}/collections/${sharingCollection.id}/groups/${groupId}`);
    message.success(t("groupRemoved"));
    // People who no longer reach it: the collection key is replaced here.
    await runKeyTasks().catch(() => undefined);
    const rows = await loadWorkspace();
    refreshVault();
    setSharingCollection((current) => rows.find((item) => item.id === current?.id) || null);
  };

  const shareCollection = async () => {
    if (!sharingCollection) return;
    if (shareAudience === "group") return shareWithGroup();
    if (shareAudience === "members" && shareEmails.length === 0) {
      message.warning(t("chooseAtLeastOnePerson"));
      return;
    }
    setSaving(true);
    try {
      const response = await axios.post(
        `/api/companies/${companyId}/collections/${sharingCollection.id}/share`,
        {
          audience: shareAudience,
          permission: sharePermission,
          emails: shareEmails,
          ...(shareAudience === "members" ? { manages: shareManages } : {}),
        }
      );
      const failed = response.data?.failed || [];
      const shared = response.data?.shared || [];
      if (shareAudience === "all" || shared.length) {
        message.success(
          shareAudience === "all"
            ? t("sharedWithAllMembers")
            : shared.length === 1
              ? t("collectionShared")
              : t("sharedWithPeople", { total: shared.length })
        );
      }
      if (failed.length) {
        message.warning(failed.map((item: { message: string }) => item.message).join("\n"));
      }
      await loadWorkspace();
      refreshVault();
      if (shareAudience === "all" || shared.length) setSharingCollection(null);
      setShareEmails([]);
      setUserOptions([]);
    } catch (error: any) {
      message.error(error?.message || t("couldNotShareTheCollection"));
    } finally {
      setSaving(false);
    }
  };

  const unshareCollection = async (target: { all?: boolean; userId?: number }) => {
    if (!sharingCollection) return;
    const params = target.all ? "all=1" : `userId=${target.userId}`;
    try {
      await axios.delete(`/api/companies/${companyId}/collections/${sharingCollection.id}/share?${params}`);
    } catch (error: any) {
      // e.g. 409 "A vault needs at least one manager."
      message.error(error?.message || t("couldNotRemoveAccess"));
      return;
    }
    message.success(target.all ? t("stoppedSharingWithEveryone") : t("accessRemoved"));
    // People who no longer reach it: the vault key is replaced here (if this browser manages it).
    await runKeyTasks().catch(() => undefined);
    const rows = await loadWorkspace();
    refreshVault();
    setSharingCollection((current) => rows.find((item) => item.id === current?.id) || null);
  };

  /** ADR-002: an owner or admin gives themselves access; logged, and the vault's managers are told. */
  const giveMeAccess = (collection: CompanyCollection) =>
    Modal.confirm({
      title: t("giveYourselfAccessTo", { title: vaultAccessLabel(collection).title }),
      content: t("thisIsLoggedAndThe"),
      okText: t("giveMeAccess"),
      onOk: async () => {
        try {
          await axios.post(`/api/companies/${companyId}/collections/${collection.id}/self-grant`, { permission: "edit" });
          message.success(t("accessGivenTheVaultOpens"));
          await loadWorkspace();
          refreshVault();
        } catch (error: any) {
          message.error(error?.message || t("couldNotGiveAccess"));
        }
      },
    });

  const setManager = async (collection: CompanyCollection, userId: number, manages: boolean) => {
    try {
      await axios.put(`/api/companies/${companyId}/collections/${collection.id}/managers/${userId}`, { manages });
      message.success(manages ? t("nowAVaultManager") : t("noLongerAVaultManager"));
      const rows = await loadWorkspace();
      setAccessCollection((current) => rows.find((item) => item.id === current?.id) || null);
      setSharingCollection((current) => (current ? rows.find((item) => item.id === current.id) || null : null));
    } catch (error: any) {
      message.error(error?.message || t("couldNotChangeTheManager"));
    }
  };

  const invite = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      message.warning(t("enterAnEmail"));
      return;
    }
    setSaving(true);
    try {
      const response = await axios.post(`/api/companies/${companyId}/invites`, {
        email: trimmed,
        role: inviteRole,
      });
      setEmail("");
      setInviteRole("member");
      setInviteOpen(false);
      const inviteLink: string | undefined = response.data?.inviteLink;
      if (response.data?.emailSent || !inviteLink) {
        message.success(response.data?.emailSent ? t("inviteSent") : t("inviteSaved"));
      } else {
        // Email isn't set up: the inviter sends the (single-use) link themselves.
        Modal.info({
          title: t("sendThisInviteLink", { trimmed }),
          width: 520,
          okText: t("done"),
          content: (
            <div className="invite-link">
              <p>
                {t("emailIsntSetUpSo", { trimmed })}
              </p>
              <Input readOnly value={inviteLink} onFocus={(event) => event.target.select()} />
              <Button
                style={{ marginTop: 8 }}
                onClick={() =>
                  navigator.clipboard
                    .writeText(inviteLink)
                    .then(() => message.success(t("linkCopied")))
                    .catch(() => message.error(t("couldNotCopySelectThe")))
                }
              >
                {t("copyInviteLink")}
              </Button>
            </div>
          ),
        });
      }
      await loadMembers();
    } catch (error: any) {
      message.error(error?.message || t("couldNotSendTheInvite"));
    } finally {
      setSaving(false);
    }
  };

  const changeRole = async (member: MemberRow, role: "admin" | "member") => {
    if (member.role === role || roleSavingId !== null) return;
    setRoleSavingId(member.id);
    try {
      await axios.put(`/api/companies/${companyId}/members/${member.id}`, { role });
      setMembers((current) =>
        current.map((item) => (item.id === member.id ? { ...item, role } : item))
      );
      message.success(
        t(role === "admin" ? "isNowAdmin" : "isNowMember", { email: member.email })
      );
    } catch (error: any) {
      message.error(error?.message || t("couldNotChangeTheRole"));
    } finally {
      setRoleSavingId(null);
    }
  };

  const removeMember = async (member: MemberRow) => {
    const deleting = member.status === "removed";
    let access: MemberAccess | null = null;
    if (member.status === "active") {
      try {
        access = (await axios.get(`/api/companies/${companyId}/members/${member.id}/access`)).data;
      } catch {
        access = null;
      }
    }
    Modal.confirm({
      width: member.status === "active" ? 480 : undefined,
      title: deleting
        ? t("deleteThisPerson")
        : member.status === "invited"
          ? t("cancelThisInvite")
          : t("remove", { email: member.email }),
      content:
        member.status === "invited" ? (
          t("theyWillNotBeAble")
        ) : member.status === "active" ? (
          <MemberAccessSummary access={access} />
        ) : (
          t("theyDisappearFromTheList")
        ),
      okText: deleting
        ? t("delete")
        : member.status === "invited"
          ? t("cancelInvite")
          : member.status === "active"
            ? t("removeAndStartOffboarding")
            : t("remove2"),
      okButtonProps: { danger: true },
      onOk: async () => {
        await axios.delete(`/api/companies/${companyId}/members/${member.id}`);
        message.success(
          deleting
            ? t("deleted")
            : member.status === "invited"
              ? t("inviteCancelled")
              : member.status === "active"
                ? t("offboardingStarted")
                : t("memberRemoved")
        );
        await loadMembers();
        // Their collection keys are replaced here and now, not at the next sign-in.
        if (member.status === "active") runKeyTasks().catch(() => undefined);
      },
    });
  };

  const saveName = async () => {
    const trimmed = companyName.trim();
    if (!trimmed) {
      message.warning(t("enterACompanyName"));
      return;
    }
    setSaving(true);
    try {
      await axios.put(`/api/companies/${companyId}`, { name: trimmed });
      await load();
      message.success(t("companyNameSaved"));
    } catch (error: any) {
      message.error(error?.message || t("couldNotSaveTheName"));
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) return null;

  if (!company) {
    return (
      <div className="manage-page">
        <Empty description={t("youDoNotHaveAccess")}>
          <Button onClick={() => navigate("/notes")}>{t("backToYourVault")}</Button>
        </Empty>
      </div>
    );
  }

  if (company.memberStatus === "invited") return null;

  const openCollectionNotes = (collection: CompanyCollection) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("collection", String(collection.id));
        next.delete("tab");
        return next;
      },
      { replace: true }
    );

  const openTab = (tab: string) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set("tab", tab);
        return next;
      },
      { replace: true }
    );

  const activityUrl = activityActor
    ? `/api/companies/${companyId}/activity?actorId=${activityActor}`
    : `/api/companies/${companyId}/activity`;

  const activeMembers = members.filter((member) => member.status === "active").length;
  const invitedMembers = members.filter((member) => member.status === "invited").length;

  const collectionsPanel = (
    <>
      <div className="manage-head">
        <div>
          <h1 className="display-font">{t("collections")}</h1>
          <p>{t("everyItemInLivesIn", { name: company.name })}</p>
        </div>
        {canManage && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setCollectionOpen(true)}>
            {t("newCollection")}
          </Button>
        )}
      </div>
      {companyCollections.length === 0 ? (
        <div className="manage-empty">{t("noCollectionsYet")}</div>
      ) : (
        <ul className="manage-list">
          {companyCollections.map((collection) => {
            const label = vaultAccessLabel(collection);
            const actions = companyCollectionActions(collection.permission, { inCompany: true, canManage });
            const canShare = canManage || label.manager;
            return (
            <li key={collection.id} className="manage-row">
              <span className="manage-icon">
                <FolderOutlined />
              </span>
              <div className="manage-main">
                {label.tag === "no-access" ? (
                  <strong>{label.title}</strong>
                ) : (
                  <button
                    type="button"
                    className="manage-title-link"
                    onClick={() => openCollectionNotes(collection)}
                    aria-label={t("open", { title: label.title })}
                  >
                    <strong>{label.title}</strong>
                  </button>
                )}
                <span>
                  {collection.noteCount != null && (
                    <>
                      {plural(collection.noteCount, "item")} ·{" "}
                    </>
                  )}
                  {viewerLabel(collection)}
                </span>
                <span>
                  <Tag color={label.tag === "no-access" ? "default" : label.tag === "edit" ? "blue" : "green"}>
                    {label.tag === "no-access" ? t("noAccess") : label.tag === "edit" ? t("edit") : t("view")}
                  </Tag>
                  {label.manager && <Tag color="purple">{t("vaultManager")}</Tag>}
                  {label.noManager && canManage && (
                    <Tooltip title={t("nobodyActiveCanHandThis")}>
                      <Tag color="warning">{t("noManager")}</Tag>
                    </Tooltip>
                  )}
                </span>
              </div>
              <div className="manage-actions">
                {label.tag === "no-access" && canManage && (
                  <Button size="small" onClick={() => giveMeAccess(collection)}>
                    {t("giveMeAccess")}
                  </Button>
                )}
                <Tooltip title={t("whoHasAccess")}>
                  <Button
                    type="text"
                    className="icon-btn"
                    icon={<TeamOutlined />}
                    aria-label={t("whoHasAccessTo", { name: collection.name })}
                    onClick={() => setAccessCollection(collection)}
                  />
                </Tooltip>
                {canShare && (
                  <Button
                    size="small"
                    icon={<ShareAltOutlined />}
                    onClick={() => {
                      setSharingCollection(collection);
                      setShareAudience(collection.companyShare ? "all" : "members");
                      setSharePermission(collection.companyShare || "view");
                      setShareEmails([]);
                      setShareManages(false);
                      setUserOptions([]);
                    }}
                  >
                    {t("share")}
                  </Button>
                )}
                {actions.length > 0 && (
                  <Dropdown
                    trigger={["click"]}
                    placement="bottomRight"
                    menu={{
                      items: [
                        ...(actions.includes("add")
                          ? [
                              {
                                key: "add",
                                icon: <FileAddOutlined />,
                                label: t("addMyItems"),
                                onClick: () => setCollectionDialog({ mode: "add", collection }),
                              },
                            ]
                          : []),
                        ...(actions.includes("rename")
                          ? [
                              {
                                key: "rename",
                                icon: <EditOutlined />,
                                label: t("rename"),
                                onClick: () => setCollectionDialog({ mode: "rename", collection }),
                              },
                            ]
                          : []),
                        ...(actions.includes("delete")
                          ? [
                              { type: "divider" as const },
                              {
                                key: "delete",
                                icon: <DeleteOutlined />,
                                label: t("delete"),
                                danger: true,
                                onClick: () =>
                                  confirmDeleteCollection({ collection, inCompany: true, onDeleted: collectionsChanged }),
                              },
                            ]
                          : []),
                      ],
                    }}
                  >
                    <Button
                      type="text"
                      className="icon-btn"
                      icon={<MoreOutlined />}
                      aria-label={t("options", { title: label.title })}
                    />
                  </Dropdown>
                )}
              </div>
            </li>
            );
          })}
        </ul>
      )}
    </>
  );

  const membersPanel = (
    <>
      <div className="manage-head">
        <div>
          <h1 className="display-font">{t("members")}</h1>
          <p>
            {t("activeCount", { number: activeMembers })}{invitedMembers ? t("invited", { invitedMembers }) : ""}
          </p>
        </div>
        <Space wrap>
          <Button onClick={() => openTab("offboarding")}>{t("offboarding")}</Button>
          <Button icon={<HistoryOutlined />} onClick={() => openTab("activity")}>
            {t("activityLog")}
          </Button>
          <Button type="primary" icon={<UserAddOutlined />} onClick={() => setInviteOpen(true)}>
            {t("invite")}
          </Button>
        </Space>
      </div>
      {membersLoading ? (
        <div className="manage-empty">
          <Spin />
        </div>
      ) : members.length === 0 ? (
        <div className="manage-empty">{t("noMembersYet")}</div>
      ) : (
        <ul className="manage-list">
          {members.map((member) => {
            const suspended = member.status === "suspended";
            const canChangeRole =
              company.role === "owner" && member.role !== "owner" && member.status !== "removed" && !suspended;
            const canManageMember =
              member.role !== "owner" && (company.role === "owner" || member.role === "member");
            const canRemove = canManageMember && member.status !== "removed" && !suspended;
            const canDelete = canManageMember && member.status === "removed";
            const removeLabel = canDelete
              ? t("deleteWord")
              : member.status === "invited"
                ? t("cancelInvite")
                : t("removeWord");
            return (
              <li key={member.id} className={`manage-row${member.status === "removed" ? " is-muted" : ""}`}>
                <span className="manage-icon is-person">{member.email.charAt(0).toUpperCase()}</span>
                <div className="manage-main">
                  <strong>{member.email}</strong>
                  <span>
                    {member.status === "active"
                      ? t("active")
                      : member.status === "invited"
                        ? t("inviteSent")
                        : member.status === "suspended"
                          ? t("suspended")
                          : t("removed")}
                  </span>
                </div>
                <div className="manage-actions">
                  {canChangeRole ? (
                    <Dropdown
                      trigger={["click"]}
                      disabled={roleSavingId === member.id}
                      menu={{
                        selectedKeys: [member.role],
                        onClick: ({ key }) => changeRole(member, key as "admin" | "member"),
                        items: [
                          { key: "member", label: t("member") },
                          { key: "admin", label: t("admin") },
                        ],
                      }}
                    >
                      <button
                        type="button"
                        className={`company-role member-role-trigger ${member.role}`}
                        disabled={roleSavingId === member.id}
                        aria-label={t("roleChangeRole", { value: roleLabel[member.role] })}
                      >
                        {roleLabel[member.role]}
                        <DownOutlined />
                      </button>
                    </Dropdown>
                  ) : (
                    <span className={`company-role ${member.role}`}>{roleLabel[member.role]}</span>
                  )}
                  {suspended && canManageMember && (
                    <Button size="small" type="link" onClick={() => openTab("offboarding")}>
                      {t("viewOffboarding")}
                    </Button>
                  )}
                  {(canRemove || canDelete) && (
                    <Tooltip title={removeLabel}>
                      <Button
                        type="text"
                        className="icon-btn is-danger"
                        icon={<DeleteOutlined />}
                        aria-label={`${removeLabel}: ${member.email}`}
                        onClick={() => removeMember(member)}
                      />
                    </Tooltip>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );

  const activityPanel = (
    <>
      <div className="manage-head">
        <div>
          <h1 className="display-font">{t("activityLog")}</h1>
          <p>
            {t("everythingThatHappenedInChanges", { name: company.name })}
          </p>
        </div>
        <Select
          allowClear
          placeholder={t("everyone")}
          style={{ minWidth: 220 }}
          value={activityActor ?? undefined}
          onChange={(value) => setActivityActor(value ?? null)}
          options={members
            .filter((member) => member.userId)
            .map((member) => ({ value: member.userId as number, label: member.email }))}
        />
      </div>
      <section className="manage-card">
        <ActivityList key={activityUrl} url={activityUrl} emptyText={t("noActivityYet")} />
      </section>
    </>
  );

  const settingsPanel = (
    <>
      <div className="manage-head">
        <div>
          <h1 className="display-font">{t("settings")}</h1>
          <p>{t("theNameGoesByAnd", { name: company.name })}</p>
        </div>
      </div>
      <section className="manage-card">
        <label htmlFor="company-name">{t("companyName")}</label>
        <div className="manage-inline">
          <Input
            id="company-name"
            maxLength={100}
            value={companyName}
            onChange={(event) => setCompanyName(event.target.value)}
            onPressEnter={saveName}
          />
          <Button type="primary" loading={saving} onClick={saveName}>
            {t("save")}
          </Button>
        </div>
      </section>
      <CompanyPoliciesSection companyId={companyId} />
      <VaultRecoverySection
        companyId={companyId}
        isOwner={company.role === "owner"}
        collections={companyCollections.map((collection) => ({ id: collection.id, name: collection.name }))}
        members={members
          .filter((member) => member.status === "active" && member.userId)
          .map((member) => ({ userId: member.userId as number, email: member.email, e2eEnabled: !!member.e2eEnabled }))}
      />
    </>
  );

  const groupsPanel = (
    <GroupsPanel
      companyId={companyId}
      companyName={company.name}
      members={members}
      collections={companyCollections}
      onChanged={async () => {
        await loadWorkspace().catch(() => undefined);
        refreshVault();
      }}
    />
  );

  const panel =
    companyTab === "groups"
      ? groupsPanel
      : companyTab === "offboarding"
        ? <OffboardingPanel companyId={companyId} companyName={company.name} />
        : companyTab === "collections"
      ? collectionsPanel
      : companyTab === "members"
        ? membersPanel
        : companyTab === "settings"
          ? settingsPanel
          : companyTab === "activity"
            ? activityPanel
            : null;

  return (
    <>
      {company.status === "suspended" && !panel && (
        <div className="company-blocked" role="alert">
          <div className="company-blocked-text">
            <strong>{t("isSuspended", { name: company.name })}</strong>
            <span>
              {company.role === "owner"
                ? t("theTeamPlanEndedUnpaid")
                : t("theCompanysPlanEndedIts")}
            </span>
          </div>
          {company.role === "owner" && (
            <Button type="primary" onClick={() => navigate("/settings/billing")}>
              {t("openBilling")}
            </Button>
          )}
        </div>
      )}
      {company.blocked === "2fa" && !panel && (
        <div className="company-blocked" role="alert">
          <div className="company-blocked-text">
            <strong>{t("requiresTwoFactorSignIn", { name: company.name })}</strong>
            <span>
              {t("setUpAnAuthenticatorApp")}
            </span>
          </div>
          <Button type="primary" onClick={() => navigate("/settings/security")}>
            {t("setUpTwoFactorSign")}
          </Button>
        </div>
      )}
      {panel ? <div className="manage-page">{panel}</div> : <NotesPage companyId={companyId} />}
      <Modal
        title={t("inviteTo", { name: company.name })}
        open={inviteOpen}
        okText={t("sendInvite")}
        confirmLoading={saving}
        onOk={invite}
        onCancel={() => {
          setEmail("");
          setInviteRole("member");
          setInviteOpen(false);
        }}
        destroyOnClose
      >
        <Input
          autoFocus
          type="email"
          placeholder={t("email")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          onPressEnter={invite}
        />
        <Select
          style={{ width: "100%", marginTop: 12 }}
          value={inviteRole}
          onChange={setInviteRole}
          options={[
            { value: "member", label: t("member") },
            { value: "admin", label: t("admin") },
          ]}
        />
      </Modal>
      <CollectionDialogs
        mode={collectionDialog?.mode || null}
        // Dialogs open only for vaults with access (the menu needs it).
        collection={
          collectionDialog
            ? {
                ...collectionDialog.collection,
                isOwner: false,
                permission: collectionDialog.collection.permission || "edit",
                noteCount: collectionDialog.collection.noteCount ?? 0,
              }
            : null
        }
        companyName={company.name}
        companyId={companyId}
        onClose={() => setCollectionDialog(null)}
        onChanged={collectionsChanged}
      />
      <Modal
        title={t("newCollection")}
        open={collectionOpen}
        okText={t("create")}
        confirmLoading={saving}
        onOk={createCollection}
        onCancel={() => {
          setCollectionName("");
          setCollectionOpen(false);
        }}
        destroyOnClose
      >
        <Input
          autoFocus
          maxLength={100}
          placeholder={t("collectionName")}
          value={collectionName}
          onChange={(event) => setCollectionName(event.target.value)}
          onPressEnter={createCollection}
        />
      </Modal>
      <Drawer
        title={accessCollection ? vaultAccessLabel(accessCollection).title : t("access")}
        open={!!accessCollection}
        onClose={() => setAccessCollection(null)}
        width={360}
      >
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          {accessCollection?.companyShare && (
            <div>{t("allCompanyMembers", { companyShare: permissionLabel(accessCollection.companyShare) })}</div>
          )}
          {accessCollection?.groups?.map((group) => (
            <div key={`group-${group.groupId}`}>
              <div>
                {group.name} <Typography.Text type="secondary">{t("groupOf", { members: group.members })}</Typography.Text>
              </div>
              <Typography.Text type="secondary">{permissionShort(group.permission)}</Typography.Text>
            </div>
          ))}
          {(accessCollection?.shares || []).length === 0 &&
          !accessCollection?.companyShare &&
          !(accessCollection?.groups || []).length ? (
            <Empty description={t("noOneHasAccess")} />
          ) : (
            accessCollection?.shares?.map((person) => (
              <div key={person.userId}>
                <div>{person.email}</div>
                <Typography.Text type="secondary">
                  {permissionShort(person.permission)}
                  {person.manages ? t("vaultManager2") : ""}
                  {person.source && GRANT_SOURCE[person.source] ? ` · ${GRANT_SOURCE[person.source]}` : ""}
                </Typography.Text>
                {(canManage || accessCollection.manages) && (
                  <div>
                    <Button size="small" type="link" onClick={() => setManager(accessCollection, person.userId, !person.manages)}>
                      {person.manages ? t("stopManaging") : t("makeManager")}
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </Space>
      </Drawer>
      <Modal
        title={sharingCollection ? t("share2", { title: vaultAccessLabel(sharingCollection).title }) : t("share")}
        open={!!sharingCollection}
        footer={null}
        onCancel={() => setSharingCollection(null)}
        destroyOnClose
      >
        <Space direction="vertical" size={12} style={{ width: "100%" }}>
          <Select
            style={{ width: "100%" }}
            value={shareAudience}
            onChange={setShareAudience}
            options={[
              { value: "members", label: t("selectedPeople") },
              // Groups are an owner/admin tool.
              ...(canManage ? [{ value: "group", label: t("aGroup") }] : []),
              { value: "all", label: t("allCompanyMembers2") },
            ]}
          />
          <Select
            style={{ width: "100%" }}
            value={sharePermission}
            onChange={setSharePermission}
            options={[
              { value: "view", label: t("view") },
              { value: "edit", label: t("edit") },
            ]}
          />
          {shareAudience === "members" && (
            <Select
              mode="multiple"
              showSearch
              filterOption={false}
              style={{ width: "100%" }}
              value={shareEmails}
              onChange={setShareEmails}
              onSearch={searchMembers}
              options={userOptions}
              optionRender={(option) => (
                <div style={{ display: "flex", flexDirection: "column" }}>
                  <span>{option.data.name}</span>
                  <span style={{ fontSize: 12, opacity: 0.7 }}>{option.data.email}</span>
                </div>
              )}
              placeholder={t("searchByNameOrEmail")}
              notFoundContent={null}
            />
          )}
          {shareAudience === "members" && (
            <Checkbox checked={shareManages} onChange={(event) => setShareManages(event.target.checked)}>
              {t("canManageVaultManagerShares")}
            </Checkbox>
          )}
          {shareAudience === "group" && (
            <Select
              style={{ width: "100%" }}
              value={shareGroupId ?? undefined}
              onChange={setShareGroupId}
              options={groupOptions}
              placeholder={groupOptions.length ? t("chooseAGroup") : t("noGroupsYetMakeOne")}
              notFoundContent={null}
            />
          )}
          <Button type="primary" loading={saving} onClick={shareCollection}>
            {shareAudience === "all" ? t("shareWithEveryone") : shareAudience === "group" ? t("shareWithTheGroup") : t("share")}
          </Button>
          {sharingCollection?.groups?.map((group) => (
            <div key={`group-${group.groupId}`} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span>
                {t("group", { name: group.name, permission: permissionLabel(group.permission) })}
              </span>
              <Button size="small" danger onClick={() => unshareGroup(group.groupId)}>
                {t("remove2")}
              </Button>
            </div>
          ))}
          {sharingCollection?.companyShare && (
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span>{t("allMembers2", { companyShare: permissionLabel(sharingCollection.companyShare) })}</span>
              <Button size="small" danger onClick={() => unshareCollection({ all: true })}>
                {t("stop")}
              </Button>
            </div>
          )}
          {sharingCollection?.shares?.map((person) => (
            <div
              key={person.userId}
              style={{ display: "flex", justifyContent: "space-between", gap: 8 }}
            >
              <span>
                {person.name || person.email} · {permissionShort(person.permission)}
                {person.manages ? t("vaultManager2") : ""}
                {person.source && GRANT_SOURCE[person.source] ? ` · ${GRANT_SOURCE[person.source]}` : ""}
              </span>
              <Button size="small" danger onClick={() => unshareCollection({ userId: person.userId })}>
                {t("remove2")}
              </Button>
            </div>
          ))}
        </Space>
      </Modal>
    </>
  );
};

export default CompanyPage;
