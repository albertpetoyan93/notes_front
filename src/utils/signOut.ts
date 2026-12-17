// Signing out reaches every open 2keevo tab of this browser (F18: "logout
// cannot leave an unlocked second tab"). Kept apart from autoLock.ts so the
// request layer (configs/axios) can use it without importing the stores.

import { forgetVaultKeys } from "../store/keyStore";
import i18n from "../i18n";

const t = i18n.getFixedT(null, "auth");

/** The localStorage key every tab listens on; autoLock uses it for lock events too. */
export const LOCK_EVENT_KEY = "keevo.lockEvent";
export const SIGNED_OUT_PREFIX = "signedOut:";

/** How long a sign-out waits for the 2keevo extension to answer before leaving the page. */
const EXTENSION_WAIT_MS = 300;

/**
 * Tell the 2keevo extension in this browser, if there is one, that the app
 * signed out: it signs out too, rather than staying signed in and later asking
 * to unlock. Its content script answers; done then, or after a moment without one.
 */
const tellExtension = (): Promise<void> =>
  new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      if (timer !== undefined) clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve();
    };
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.source === "keevo-extension" && event.data?.type === "keevo-signed-out-ack") finish();
    };
    try {
      window.addEventListener("message", onMessage);
      timer = setTimeout(finish, EXTENSION_WAIT_MS);
      window.postMessage({ source: "keevo-web", type: "keevo-signed-out" }, window.location.origin);
    } catch {
      finish();
    }
  });

/**
 * Tell the other tabs and the 2keevo extension that this browser is signed out.
 * Resolves once the extension has heard (or did not answer in time), so a page
 * about to reload can wait for it.
 */
export const announceSignedOut = (): Promise<void> => {
  try {
    window.localStorage.setItem(LOCK_EVENT_KEY, `${SIGNED_OUT_PREFIX}${Date.now()}`);
  } catch {
    /* Private window: the other tabs find out on their next request. */
  }
  return tellExtension();
};

/** Only a refused refresh (401) ends the sign-in; offline or a server error (5xx) doesn't. */
export const endsSignIn = (refreshError: { response?: { status?: number } } | null | undefined) =>
  refreshError?.response?.status === 401;

// Every page of the app, not only the signed-in layout: a tab on /keevo or
// /auth/recovery-key holds keys too, and would otherwise hand them to the extension.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("storage", (event: StorageEvent) => {
    if (event.key === LOCK_EVENT_KEY && event.newValue?.startsWith(SIGNED_OUT_PREFIX)) forgetVaultKeys();
  });
}

/** Signed out without the person asking (the server refused): forget this tab's keys and tell the others. */
export const signedOutHere = () => {
  forgetVaultKeys();
  void announceSignedOut();
};

/** A refused refresh: forget this tab's keys and tell the others always; leave for sign-in unless already there. */
export const afterRefusedRefresh = (
  pathname: string,
  search: string,
  reason: string | undefined,
  go: (target: string) => void
) => {
  signedOutHere();
  const target = loginRedirect(pathname, search, reason);
  if (target) go(target);
};

/** Where to send someone whose sign-in ended; null when they're already on a sign-in page. */
export const loginRedirect = (pathname: string, search: string, reason?: string): string | null => {
  if (pathname.startsWith("/auth/")) return null;
  const params = new URLSearchParams();
  if (pathname.startsWith("/keevo")) params.set("next", pathname + search);
  if (reason === "idle_signed_out") params.set("ended", "idle");
  const query = params.toString();
  return query ? `/auth/login?${query}` : "/auth/login";
};

/** What the sign-in page says about why it's showing. */
export const loginNotice = (ended: string | null) =>
  ended === "idle" ? t("youWereSignedOutAfter") : null;
