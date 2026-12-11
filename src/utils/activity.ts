import { fetcherPost } from "../configs/axios";
import i18n from "../i18n";
import { days, plural } from "../i18n/count";
import { fieldLabel } from "../i18n/fieldLabel";
import { formatDate } from "../i18n/format";

const t = i18n.getFixedT(null, "activity");
const shell = i18n.getFixedT(null, "shell");

export interface ActivityEvent {
  id: number;
  action: string;
  actorId: number | null;
  actorName: string | null;
  targetUserId: number | null;
  targetName: string | null;
  noteId: number | null;
  collectionId: number | null;
  details: Record<string, any>;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface ActivityPage {
  events: ActivityEvent[];
  next: number | null;
}

const quote = (value: unknown, otherwise = t("anItem")) => (value ? t("quoted", { name: String(value) }) : otherwise);

const permissionText = (details: Record<string, any>) => {
  const level = details.permission === "edit" ? t("canEdit") : t("canView");
  if (!details.expiresAt) return level;
  return t("until", { level, date: formatDate(details.expiresAt) });
};

/** The name that starts a line. French verbs agree with a name, not with "Vous". */
export const actorLabel = (event: Pick<ActivityEvent, "actorId" | "actorName">, myId?: number | null) => {
  if (!event.actorId || event.actorId !== myId) return event.actorName || shell("someoneActor");
  return i18n.language === "fr" && event.actorName ? t("youNamed", { name: event.actorName }) : shell("youActor");
};

/** What a company policy change says, by the policy's stored key. */
const policyText = (key: string, d: Record<string, any>) => {
  switch (key) {
    case "require2fa":
      return d.require2fa ? t("require2faOn") : t("require2faOff");
    case "minPasswordLength":
      return d.minPasswordLength ? t("minLength", { length: d.minPasswordLength }) : t("minLengthOff");
    case "maxIdleMinutes":
      return d.maxIdleMinutes ? t("maxIdle", { count: Number(d.maxIdleMinutes) }) : t("maxIdleOff");
    case "maxSessionDays":
      return d.maxSessionDays ? t("maxSession", { days: days(Number(d.maxSessionDays)) }) : t("maxSessionOff");
    default:
      return key;
  }
};

/**
 * One line of the log, without the person ("created "Prod DB"").
 * `withTitle` is off in an item's own history, where the title is obvious.
 */
export const describeActivity = (event: ActivityEvent, withTitle = true) => {
  const d = event.details || {};
  const item = withTitle ? quote(d.title) : t("thisItem");
  const target = event.targetName || d.email || t("someone");
  const collection = quote(d.collectionName, t("aCollection"));
  const group = quote(d.group, t("aGroup"));
  const extension = d.kind === "extension";

  switch (event.action) {
    case "login":
      if (d.passkey) return extension ? t("loginExtensionPasskey") : t("loginPasskey");
      if (d.twoFactor) return extension ? t("loginExtensionTwoFactor") : t("loginTwoFactor");
      return extension ? t("loginExtension") : t("login");
    case "login_failed":
      return extension ? t("loginFailedExtension") : t("loginFailed");
    case "two_factor_failed":
      return t("twoFactorFailed");
    case "two_factor_enabled":
      return t("twoFactorEnabled");
    case "two_factor_disabled":
      return t("twoFactorDisabled");
    case "recovery_codes_regenerated":
      return t("recoveryCodesRegenerated");
    case "trial_started":
      return d.plan === "team" ? t("trialTeam") : d.plan === "family" ? t("trialFamily") : t("trialPremium");
    case "family_invited":
      return t("familyInvited");
    case "family_joined":
      return t("familyJoined");
    case "family_left":
      return t("familyLeft");
    case "company_exported":
      return t("companyExported");
    case "discount_requested":
      return d.kind === "school" ? t("discountSchool") : t("discountNonprofit");
    case "passkey_added":
      return d.name ? t("passkeyAddedNamed", { name: d.name }) : t("passkeyAdded");
    case "passkey_removed":
      return d.name ? t("passkeyRemovedNamed", { name: d.name }) : t("passkeyRemoved");
    case "session_revoked":
      return t("sessionRevoked");
    case "other_sessions_revoked":
      return t("otherSessionsRevoked");
    case "session_token_reused":
      // Not something the person did: someone may have copied a sign-in (F18).
      if (d.likelyLostAnswer) return extension ? t("tokenLostExtension") : t("tokenLost");
      return extension ? t("tokenReusedExtension") : t("tokenReused");
    case "password_reset":
      return t("passwordReset");
    case "secret_link_created":
      return d.label ? t("linkCreatedNamed", { label: d.label }) : t("linkCreated");
    case "secret_link_revoked":
      return t("linkRevoked");
    case "secret_link_opened":
      return d.label ? t("linkOpenedNamed", { label: d.label }) : t("linkOpened");
    case "session_unlocked":
      return d.method === "passkey" ? t("unlockedPasskey") : t("unlocked");
    case "unlock_failed":
      return t("unlockFailed");
    case "auto_lock_changed":
      if (!Number(d.minutes)) return t("autoLockOff");
      return Number(d.minutes) === 60 ? t("autoLockHour") : t("autoLockMinutes", { count: Number(d.minutes) });
    case "web_session_length_changed":
      return Number(d.hours) >= 72
        ? t("staySignedInDays", { days: days(Number(d.hours) / 24) })
        : t("staySignedInHours", { count: Number(d.hours) });
    case "item_created":
      return t("itemCreated", { item });
    case "item_updated":
      return t("itemUpdated", { item });
    case "item_version_viewed":
      return t("versionViewed", { item });
    case "item_version_restored":
      return d.versionDate
        ? t("versionRestoredFrom", { item, date: formatDate(String(d.versionDate)) })
        : t("versionRestored", { item });
    case "item_trashed":
      return t("itemTrashed", { item });
    case "item_restored":
      return t("itemRestored", { item });
    case "item_moved":
      return d.collectionName ? t("itemMoved", { item, collection }) : t("itemTakenOut", { item });
    case "trash_emptied":
      return t("trashEmptied", { items: plural(Number(d.count), "item") });
    case "field_revealed": {
      const field = d.field ? t("fieldName", { name: fieldLabel(String(d.field)) }) : t("aSecret");
      return withTitle ? t("revealedIn", { field, title: quote(d.title) }) : t("revealed", { field });
    }
    case "field_copied": {
      const field = d.field ? t("fieldName", { name: fieldLabel(String(d.field)) }) : t("aField");
      return withTitle ? t("copiedFrom", { field, title: quote(d.title) }) : t("copied", { field });
    }
    case "item_autofilled": {
      const login = withTitle ? item : t("thisLogin");
      return d.host ? t("autofilledOn", { item: login, host: d.host }) : t("autofilled", { item: login });
    }
    case "vault_exported":
      return d.count !== undefined ? t("vaultExportedCount", { items: plural(Number(d.count), "item") }) : t("vaultExported");
    case "vault_imported":
      return d.count != null ? t("vaultImported", { items: plural(Number(d.count), "item") }) : t("vaultImportedSome");
    case "item_shared":
      return t("itemShared", { item, target, permission: permissionText(d) });
    case "item_share_revoked":
      return t("shareRevoked", { item, target });
    case "item_share_left":
      return t("shareLeft", { item });
    case "collection_shared": {
      if (d.audience === "all") return t("collectionSharedAll", { collection });
      const who = event.targetName || (d.people ? plural(Number(d.people), "person") : t("someone"));
      return d.permission
        ? t("collectionSharedAs", { collection, target: who, permission: permissionText(d) })
        : t("collectionShared", { collection, target: who });
    }
    case "collection_share_revoked":
      return d.audience === "all" ? t("collectionUnsharedAll", { collection }) : t("collectionUnshared", { collection, target });
    case "collection_left":
      return t("collectionLeft", { collection });
    case "member_invited": {
      const invited = d.email || t("someone");
      return d.role === "admin" ? t("invitedAdmin", { target: invited }) : t("invitedMember", { target: invited });
    }
    case "member_removed":
      return t("memberRemoved", { target });
    case "company_policy_changed": {
      const changed = Array.isArray(d.changed) ? (d.changed as string[]) : [];
      return changed.map((key) => policyText(key, d)).join(", ") || t("policiesChanged");
    }
    case "emergency_invited":
      return t("emergencyInvited");
    case "emergency_accepted":
      return t("emergencyAccepted");
    case "emergency_confirmed":
      return t("emergencyConfirmed");
    case "emergency_requested":
      return t("emergencyRequested");
    case "emergency_approved":
      return t("emergencyApproved");
    case "emergency_refused":
      return d.ended ? t("emergencyEnded") : t("emergencyRefused");
    case "emergency_removed":
      return t("emergencyRemoved", { target });
    case "emergency_left":
      return t("emergencyLeft", { target });
    case "emergency_viewed":
      return t("emergencyViewed", { target });
    case "attachment_added":
      return t("fileAdded", { item });
    case "attachment_downloaded":
      return t("fileDownloaded", { item });
    case "attachment_deleted":
      return t("fileDeleted", { item });
    case "group_created":
      return t("groupCreated", { group });
    case "group_renamed":
      return t("groupRenamed", { group });
    case "group_deleted":
      return t("groupDeleted", { group });
    case "group_member_added":
      return t("groupMemberAdded", { target, group });
    case "group_member_removed":
      return t("groupMemberRemoved", { target, group });
    case "collection_group_shared":
      return t("groupShared", { collection, group, permission: d.permission === "edit" ? t("canEdit") : t("canView") });
    case "collection_group_unshared":
      return t("groupUnshared", { collection, group });
    case "group_join_requested":
      return t("joinRequested", { group });
    case "group_request_approved":
      return t("requestApproved", { target, group });
    case "group_request_declined":
      return t("requestDeclined", { target, group });
    case "offboarding_started":
      return t("offboardingStarted", { target });
    case "offboarding_completed":
      return t("offboardingCompleted", { target });
    case "offboarding_task_updated":
      return t("offboardingTask", { item });
    case "item_moved_to_company":
      return t("movedToCompany", { item });
    case "member_role_changed":
      return d.role === "admin" ? t("madeAdmin", { target }) : t("madeMember", { target });
    case "support_action": {
      // The server's words already start with "2keevo support"; the row starts with the person.
      const what = String(d.what || "").replace(/^2keevo support:?\s*/i, "");
      return t("supportAction", { what: what || t("supportChanged") });
    }
    default:
      return event.action.replace(/_/g, " ");
  }
};

/** Actions where something was exposed or went wrong: shown with a warning colour. */
export const isNotableActivity = (action: string) =>
  [
    "login_failed",
    "session_token_reused",
    "two_factor_failed",
    "two_factor_disabled",
    "unlock_failed",
    "secret_link_opened",
    "passkey_removed",
    "field_revealed",
    "field_copied",
    "vault_exported",
    "emergency_requested",
    "emergency_viewed",
    "attachment_downloaded",
  ].includes(action);

/**
 * Tell the API that a secret was shown or copied, for the item's history.
 * Fire and forget: the vault keeps working if this fails.
 */
export const reportSecretUse = (
  noteId: number,
  action: "field_revealed" | "field_copied",
  field: string
) => {
  fetcherPost(`/api/notes/${noteId}/events`, { action, field }).catch(() => undefined);
};
