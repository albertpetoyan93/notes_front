import { useSyncExternalStore } from "react";
import axiosServices, { setRequestLanguage } from "../configs/axios";
import dayjs from "../utils/dayjs";
import i18n from "./index";
import { asLanguage, frenchEnabled, languageFromLink, resolveLanguage, storedLanguage, storeLanguage, type Language } from "./language";

const SETTINGS = "/api/auth/settings";

// A choice made here that didn't reach the account (offline, locked session).
let unsaved: Language | null = null;

const current = (): Language => asLanguage(i18n.language) || "en";

/** Show the app in this language. Nothing is sent to the server. */
export const applyLanguage = (language: Language) => {
  i18n.changeLanguage(language);
  dayjs.locale(language);
  if (typeof document !== "undefined") document.documentElement.lang = language;
  if (frenchEnabled()) storeLanguage(language);
  setRequestLanguage(language);
};

/** Takes `lang=` out of the address once it has been read, keeping everything else. */
const dropLinkLanguage = () => {
  const params = new URLSearchParams(location.search);
  params.delete("lang");
  const query = params.toString();
  history.replaceState(history.state, "", `${location.pathname}${query ? `?${query}` : ""}${location.hash}`);
};

/** Before the first render: a link's language (from the website), else this browser's choice, else its language. */
export const startLanguage = () => {
  const link = typeof location === "undefined" ? null : languageFromLink(location.search);
  applyLanguage(
    resolveLanguage({
      link,
      stored: storedLanguage(),
      browser: typeof navigator === "undefined" ? undefined : navigator.language,
      french: frenchEnabled(),
    })
  );
  if (link) dropLinkLanguage();
};

const save = async (language: Language) => {
  try {
    await axiosServices.patch(SETTINGS, { locale: language });
    unsaved = null;
  } catch {
    // Kept for the next sign-in check; the screen has already switched.
    unsaved = language;
  }
};

/** The person picked a language. Never rejects. */
export const chooseLanguage = async (language: Language, signedIn: boolean) => {
  // Saved before switching: the redrawn screens must not read the old account value.
  if (signedIn) await save(language);
  applyLanguage(language);
};

/** After sign-in: the account's language wins; an account without one gets this one. */
export const syncAccountLanguage = async (me: { locale?: string | null } | null | undefined) => {
  if (!frenchEnabled()) return;
  if (unsaved) {
    applyLanguage(unsaved);
    await save(unsaved);
    return;
  }
  const account = asLanguage(me?.locale);
  if (!account) await save(current());
  else if (account !== current()) applyLanguage(account);
};

const subscribe = (onChange: () => void) => {
  i18n.on("languageChanged", onChange);
  return () => i18n.off("languageChanged", onChange);
};

export const useLanguage = () => useSyncExternalStore(subscribe, current);
