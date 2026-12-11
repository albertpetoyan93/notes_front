// Auto-lock after idle time. The server keeps the real lock (a locked session
// can't read the vault); this side notices idle time, shows the lock screen,
// and keeps every open 2keevo tab in step.

import { fetcherPost } from "../configs/axios";
import { forgetVaultKeys } from "../store/keyStore";
import { useLockStore } from "../store/lockStore";
import { useNoteStore } from "../store/noteStore";
import { useVaultStore } from "../store/vaultStore";
import { LOCK_EVENT_KEY, SIGNED_OUT_PREFIX } from "./signOut";
import i18n from "../i18n";

const t = i18n.getFixedT(null, "auth");

export const AUTO_LOCK_CHOICES = [5, 15, 30, 60, 120, 240, 360, 480, 600, 720, 1440, 0] as const;
/** The browser extension has its own list, from 5 minutes up to 12 hours. */
export const EXTENSION_AUTO_LOCK_CHOICES = [5, 15, 30, 60, 180, 360, 480, 600, 720, 0] as const;
export const DEFAULT_AUTO_LOCK_MINUTES = 15;

const ACTIVITY_KEY = "keevo.lastActivity";

export const autoLockLabel = (minutes: number) => {
  if (minutes === 0) return t("autoLockNever");
  if (minutes >= 60 && minutes % 60 === 0) return t("afterHours", { count: minutes / 60 });
  return t("afterMinutes", { count: minutes });
};

/** "15 minutes", "2 hours". */
export const durationLabel = (minutes: number) =>
  minutes >= 60 && minutes % 60 === 0 ? t("hoursPlain", { count: minutes / 60 }) : t("minutesPlain", { count: minutes });

let lastLocalActivity = Date.now();

/** Input in this tab: remember it, and share it with the other tabs. */
export const noteActivity = (now = Date.now()) => {
  const previous = lastLocalActivity;
  lastLocalActivity = now;
  if (now - previous < 5000) return;
  try {
    window.localStorage.setItem(ACTIVITY_KEY, String(now));
  } catch {
    /* Private window: this tab still counts its own activity. */
  }
};

/** The latest input in any 2keevo tab of this browser. */
export const lastActivity = () => {
  let shared = 0;
  try {
    shared = Number(window.localStorage.getItem(ACTIVITY_KEY)) || 0;
  } catch {
    /* Ignored. */
  }
  return Math.max(lastLocalActivity, shared);
};

const announce = (state: "locked" | "unlocked") => {
  try {
    window.localStorage.setItem(LOCK_EVENT_KEY, `${state}:${Date.now()}`);
  } catch {
    /* Other tabs find out on their next request instead. */
  }
};

/** Drop loaded items from memory, so nothing readable stays in the page. */
export const forgetVaultData = () => {
  useVaultStore.setState({ summary: [], collections: [], loaded: false });
  useNoteStore.setState({ notes: [] });
  // End-to-end accounts: the open keys go too; unlocking re-derives them.
  forgetVaultKeys();
};

export const showLocked = () => {
  if (useLockStore.getState().locked) return;
  useLockStore.getState().setLocked(true);
  forgetVaultData();
};

/** Lock now: on the server, in this tab, and in the other tabs. */
export const lockVault = async () => {
  showLocked();
  announce("locked");
  try {
    await fetcherPost("/api/auth/lock", {});
  } catch {
    /* Already signed out or offline: the lock screen is shown anyway. */
  }
};

export const afterUnlock = () => {
  lastLocalActivity = Date.now();
  useLockStore.getState().setLocked(false);
  announce("unlocked");
};

const goToSignIn = () => {
  window.location.href = "/auth/login";
};

/** Another tab locked, unlocked or signed out. */
export const onLockEvent = (value: string | null, leave: () => void = goToSignIn) => {
  if (!value) return;
  if (value.startsWith(SIGNED_OUT_PREFIX)) {
    // Signed out elsewhere: nothing readable may stay in this tab.
    forgetVaultData();
    leave();
  } else if (value.startsWith("locked:")) showLocked();
  else if (value.startsWith("unlocked:")) {
    lastLocalActivity = Date.now();
    useLockStore.getState().setLocked(false);
  }
};

export const LOCK_STORAGE_KEYS = { activity: ACTIVITY_KEY, event: LOCK_EVENT_KEY };
