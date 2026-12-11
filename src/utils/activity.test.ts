import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import i18n from "../i18n";
import { ActivityEvent, actorLabel, describeActivity } from "./activity";

vi.mock("../configs/axios", () => ({ fetcherPost: vi.fn() }));

type Case = [action: string, details?: Record<string, unknown>, extra?: Partial<ActivityEvent>, withTitle?: boolean];

const item = { title: "Prod DB" };
const when = "2026-12-08T12:00:00Z";

const CASES: Case[] = [
  ["login"],
  ["login", { passkey: true }],
  ["login", { twoFactor: true }],
  ["login", { kind: "extension" }],
  ["login", { kind: "extension", passkey: true }],
  ["login", { kind: "extension", twoFactor: true }],
  ["login_failed"],
  ["login_failed", { kind: "extension" }],
  ["two_factor_failed"],
  ["two_factor_enabled"],
  ["two_factor_disabled"],
  ["recovery_codes_regenerated"],
  ["trial_started", { plan: "team" }],
  ["trial_started", { plan: "family" }],
  ["trial_started", { plan: "premium" }],
  ["family_invited"],
  ["family_joined"],
  ["family_left"],
  ["company_exported"],
  ["discount_requested", { kind: "school" }],
  ["discount_requested", { kind: "nonprofit" }],
  ["passkey_added"],
  ["passkey_added", { name: "Laptop" }],
  ["passkey_removed"],
  ["passkey_removed", { name: "Laptop" }],
  ["session_revoked"],
  ["other_sessions_revoked"],
  ["session_token_reused"],
  ["session_token_reused", { kind: "extension" }],
  ["session_token_reused", { likelyLostAnswer: true }],
  ["session_token_reused", { likelyLostAnswer: true, kind: "extension" }],
  ["password_reset"],
  ["secret_link_created"],
  ["secret_link_created", { label: "Wi-Fi" }],
  ["secret_link_revoked"],
  ["secret_link_opened"],
  ["secret_link_opened", { label: "Wi-Fi" }],
  ["session_unlocked"],
  ["session_unlocked", { method: "passkey" }],
  ["unlock_failed"],
  ["auto_lock_changed", { minutes: 0 }],
  ["auto_lock_changed", { minutes: 60 }],
  ["auto_lock_changed", { minutes: 15 }],
  ["web_session_length_changed", { hours: 12 }],
  ["web_session_length_changed", { hours: 168 }],
  ["item_created", item],
  ["item_created"],
  ["item_created", item, {}, false],
  ["item_updated", item],
  ["item_version_viewed", item],
  ["item_version_restored", item],
  ["item_version_restored", { ...item, versionDate: when }],
  ["item_trashed", item],
  ["item_restored", item],
  ["item_moved", { ...item, collectionName: "Ops" }],
  ["item_moved", item],
  ["trash_emptied", { count: 1 }],
  ["trash_emptied", { count: 3 }],
  ["field_revealed", { ...item, field: "Password" }],
  ["field_revealed", item],
  ["field_revealed", { field: "Password" }, {}, false],
  ["field_copied", { ...item, field: "Password" }],
  ["field_copied", item],
  ["item_autofilled", { ...item, host: "example.com" }],
  ["item_autofilled", item, {}, false],
  ["vault_exported"],
  ["vault_exported", { count: 12 }],
  ["vault_imported", { count: 12 }],
  ["vault_imported"],
  ["item_shared", { ...item, permission: "edit" }, { targetName: "Ana" }],
  ["item_shared", { ...item, expiresAt: when }],
  ["item_share_revoked", { ...item, email: "a@example.com" }],
  ["item_share_left", item],
  ["collection_shared", { collectionName: "Ops", audience: "all" }],
  ["collection_shared", { collectionName: "Ops", people: 3 }],
  ["collection_shared", { collectionName: "Ops", permission: "view" }, { targetName: "Ana" }],
  ["collection_shared"],
  ["collection_share_revoked", { collectionName: "Ops", audience: "all" }],
  ["collection_share_revoked", { collectionName: "Ops" }, { targetName: "Ana" }],
  ["collection_left", { collectionName: "Ops" }],
  ["member_invited", { email: "a@example.com", role: "admin" }],
  ["member_invited"],
  ["member_removed", {}, { targetName: "Ana" }],
  ["company_policy_changed", { changed: ["require2fa", "minPasswordLength", "maxIdleMinutes", "maxSessionDays"], require2fa: true, minPasswordLength: 16, maxIdleMinutes: 15, maxSessionDays: 1 }],
  ["company_policy_changed", { changed: ["require2fa", "minPasswordLength", "maxIdleMinutes", "maxSessionDays"] }],
  ["company_policy_changed", { changed: ["maxSessionDays"], maxSessionDays: 30 }],
  ["company_policy_changed", { changed: ["newPolicy"] }],
  ["company_policy_changed"],
  ["emergency_invited"],
  ["emergency_accepted"],
  ["emergency_confirmed"],
  ["emergency_requested"],
  ["emergency_approved"],
  ["emergency_refused"],
  ["emergency_refused", { ended: true }],
  ["emergency_removed", {}, { targetName: "Ana" }],
  ["emergency_left", {}, { targetName: "Ana" }],
  ["emergency_viewed", {}, { targetName: "Ana" }],
  ["attachment_added", item],
  ["attachment_downloaded", item],
  ["attachment_deleted", item],
  ["group_created", { group: "Dev" }],
  ["group_renamed", { group: "Dev" }],
  ["group_deleted"],
  ["group_member_added", { group: "Dev" }, { targetName: "Ana" }],
  ["group_member_removed", { group: "Dev" }, { targetName: "Ana" }],
  ["collection_group_shared", { collectionName: "Ops", group: "Dev", permission: "edit" }],
  ["collection_group_shared", { collectionName: "Ops", group: "Dev" }],
  ["collection_group_unshared", { collectionName: "Ops", group: "Dev" }],
  ["group_join_requested", { group: "Dev" }],
  ["group_request_approved", { group: "Dev" }, { targetName: "Ana" }],
  ["group_request_declined", { group: "Dev" }, { targetName: "Ana" }],
  ["offboarding_started", {}, { targetName: "Ana" }],
  ["offboarding_completed", {}, { targetName: "Ana" }],
  ["offboarding_task_updated", item],
  ["item_moved_to_company", item],
  ["member_role_changed", { role: "admin" }, { targetName: "Ana" }],
  ["member_role_changed", {}, { targetName: "Ana" }],
  ["support_action", { what: "2keevo support: reset two-factor sign-in." }],
  ["support_action"],
  ["something_new"],
];

const lines = () =>
  CASES.map(([action, details = {}, extra = {}, withTitle]) => {
    const event = { action, details, targetName: null, ...extra } as ActivityEvent;
    return `${action} | ${describeActivity(event, withTitle)}`;
  });

describe("the activity log in both languages", () => {
  beforeAll(() => vi.stubGlobal("navigator", { language: "en-US" }));
  afterAll(async () => {
    vi.unstubAllGlobals();
    await i18n.changeLanguage("en");
  });

  it("keeps every English line as it was", async () => {
    await i18n.changeLanguage("en");
    expect(lines()).toMatchInlineSnapshot(`
      [
        "login | signed in",
        "login | signed in with a passkey",
        "login | signed in with 2FA",
        "login | signed in to the browser extension",
        "login | signed in to the browser extension with a passkey",
        "login | signed in to the browser extension with 2FA",
        "login_failed | entered a wrong password",
        "login_failed | entered a wrong password in the browser extension",
        "two_factor_failed | entered a wrong 2FA code",
        "two_factor_enabled | turned on two-factor authentication",
        "two_factor_disabled | turned off two-factor authentication",
        "recovery_codes_regenerated | created new recovery codes",
        "trial_started | started a free Team trial",
        "trial_started | started a free Family trial",
        "trial_started | started a free Premium trial",
        "family_invited | invited someone to their family",
        "family_joined | joined a family",
        "family_left | left a family",
        "company_exported | exported a company's items",
        "discount_requested | asked for the school discount",
        "discount_requested | asked for the nonprofit discount",
        "passkey_added | added a passkey",
        "passkey_added | added a passkey (Laptop)",
        "passkey_removed | removed a passkey",
        "passkey_removed | removed a passkey (Laptop)",
        "session_revoked | signed out a device",
        "other_sessions_revoked | signed out all other devices",
        "session_token_reused | — an old sign-in was used again, so it was signed out",
        "session_token_reused | — an old sign-in to the browser extension was used again, so it was signed out",
        "session_token_reused | — a sign-in ended: an old sign-in was used again from the same device (probably a lost connection)",
        "session_token_reused | — the browser extension's sign-in ended: an old sign-in was used again from the same device (probably a lost connection)",
        "password_reset | reset the password",
        "secret_link_created | made a one-time link",
        "secret_link_created | made a one-time link "Wi-Fi"",
        "secret_link_revoked | cancelled a one-time link",
        "secret_link_opened | had a one-time link opened by someone",
        "secret_link_opened | had a one-time link "Wi-Fi" opened by someone",
        "session_unlocked | unlocked 2keevo",
        "session_unlocked | unlocked 2keevo with a passkey",
        "unlock_failed | entered a wrong password to unlock 2keevo",
        "auto_lock_changed | turned off auto-lock",
        "auto_lock_changed | set auto-lock to 1 hour",
        "auto_lock_changed | set auto-lock to 15 minutes",
        "web_session_length_changed | set the vault app to stay signed in for 12 hours",
        "web_session_length_changed | set the vault app to stay signed in for 7 days",
        "item_created | created "Prod DB"",
        "item_created | created an item",
        "item_created | created this item",
        "item_updated | edited "Prod DB"",
        "item_version_viewed | opened an older version of "Prod DB"",
        "item_version_restored | restored an older version of "Prod DB"",
        "item_version_restored | restored an older version of "Prod DB" (from 12/8/2026)",
        "item_trashed | moved "Prod DB" to Trash",
        "item_restored | restored "Prod DB" from Trash",
        "item_moved | moved "Prod DB" to "Ops"",
        "item_moved | took "Prod DB" out of its collection",
        "trash_emptied | emptied Trash (1 item)",
        "trash_emptied | emptied Trash (3 items)",
        "field_revealed | revealed Password in "Prod DB"",
        "field_revealed | revealed a secret in "Prod DB"",
        "field_revealed | revealed Password",
        "field_copied | copied Password from "Prod DB"",
        "field_copied | copied a field from "Prod DB"",
        "item_autofilled | got "Prod DB" in the browser extension on example.com",
        "item_autofilled | got this login in the browser extension",
        "vault_exported | exported the vault",
        "vault_exported | exported the vault (12 items)",
        "vault_imported | imported 12 items",
        "vault_imported | imported some items",
        "item_shared | shared "Prod DB" with Ana (can edit)",
        "item_shared | shared "Prod DB" with someone (can view, until 12/8/2026)",
        "item_share_revoked | stopped sharing "Prod DB" with a@example.com",
        "item_share_left | removed "Prod DB" from their list",
        "collection_shared | shared "Ops" with everyone in the company",
        "collection_shared | shared "Ops" with 3 people",
        "collection_shared | shared "Ops" with Ana (can view)",
        "collection_shared | shared a collection with someone",
        "collection_share_revoked | stopped sharing "Ops" with the company",
        "collection_share_revoked | stopped sharing "Ops" with Ana",
        "collection_left | left the shared collection "Ops"",
        "member_invited | invited a@example.com as an admin",
        "member_invited | invited someone as a member",
        "member_removed | removed Ana from the company",
        "company_policy_changed | required two-factor authentication, set the minimum password length to 16, set auto-lock to at most 15 minutes, set sign-ins to end after 1 day",
        "company_policy_changed | stopped requiring two-factor authentication, removed the minimum password length, removed the auto-lock limit, removed the sign-in age limit",
        "company_policy_changed | set sign-ins to end after 30 days",
        "company_policy_changed | newPolicy",
        "company_policy_changed | changed the security policies",
        "emergency_invited | added an emergency contact",
        "emergency_accepted | accepted being someone's emergency contact",
        "emergency_confirmed | confirmed an emergency contact",
        "emergency_requested | asked for emergency access",
        "emergency_approved | approved an emergency access request",
        "emergency_refused | refused an emergency access request",
        "emergency_refused | ended someone's emergency access",
        "emergency_removed | removed Ana as an emergency contact",
        "emergency_left | stopped being Ana's emergency contact",
        "emergency_viewed | opened Ana's vault with emergency access",
        "attachment_added | added a file to "Prod DB"",
        "attachment_downloaded | downloaded a file from "Prod DB"",
        "attachment_deleted | deleted a file from "Prod DB"",
        "group_created | created the group "Dev"",
        "group_renamed | renamed a group to "Dev"",
        "group_deleted | deleted the group a group",
        "group_member_added | added Ana to "Dev"",
        "group_member_removed | took Ana out of "Dev"",
        "collection_group_shared | shared "Ops" with "Dev" (can edit)",
        "collection_group_shared | shared "Ops" with "Dev" (can view)",
        "collection_group_unshared | stopped sharing "Ops" with "Dev"",
        "group_join_requested | asked to join "Dev"",
        "group_request_approved | let Ana join "Dev"",
        "group_request_declined | declined Ana's request to join "Dev"",
        "offboarding_started | started offboarding Ana",
        "offboarding_completed | finished offboarding Ana",
        "offboarding_task_updated | updated an offboarding task for "Prod DB"",
        "item_moved_to_company | moved "Prod DB" to the company",
        "member_role_changed | made Ana an admin",
        "member_role_changed | made Ana a member",
        "support_action | — 2keevo support: reset two-factor sign-in.",
        "support_action | — 2keevo support: changed something on the account.",
        "something_new | something new",
      ]
    `);
  });

  const line = (action: string, details = {}, extra = {}, withTitle?: boolean) =>
    describeActivity({ action, details, targetName: null, ...extra } as ActivityEvent, withTitle).replace(/ /g, " ");

  it("writes the lines in French", async () => {
    await i18n.changeLanguage("fr");
    expect(line("login", { passkey: true })).toBe("s’est connecté avec une clé d’accès");
    expect(line("item_created", item)).toBe("a créé « Prod DB »");
    expect(line("item_created", {}, {}, false)).toBe("a créé cet élément");
    expect(line("trash_emptied", { count: 3 })).toBe("a vidé la corbeille (3 éléments)");
    expect(line("field_copied", { ...item, field: "Password" })).toBe("a copié « Mot de passe » depuis « Prod DB »");
    expect(line("item_shared", { ...item, expiresAt: when }, { targetName: "Ana" })).toBe(
      "a partagé « Prod DB » avec Ana (lecture seule, jusqu’au 08/12/2026)"
    );
    // What the server stored is shown as stored.
    expect(line("support_action", { what: "2keevo support: reset two-factor sign-in." })).toBe(
      "— assistance 2keevo : reset two-factor sign-in."
    );
  });

  it("leaves no English line behind", async () => {
    await i18n.changeLanguage("en");
    const english = lines();
    await i18n.changeLanguage("fr");
    const same = lines().filter((text, index) => text === english[index]);
    // A policy this version does not know and an event it does not know stay as stored.
    expect(same).toEqual(["company_policy_changed | newPolicy", "something_new | something new"]);
  });

  it("names the reader so the French sentence still agrees", async () => {
    const mine = { actorId: 5, actorName: "Ana" } as ActivityEvent;
    const other = { actorId: 6, actorName: null } as ActivityEvent;
    await i18n.changeLanguage("en");
    expect(actorLabel(mine, 5)).toBe("You");
    expect(actorLabel(other, 5)).toBe("Someone");
    await i18n.changeLanguage("fr");
    expect(actorLabel(mine, 5)).toBe("Ana (vous)");
    expect(actorLabel(other, 5)).toBe("Quelqu’un");
  });
});
