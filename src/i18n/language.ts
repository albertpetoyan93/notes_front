export type Language = "en" | "fr";

const STORAGE_KEY = "keevo-language";

/** "fr", "fr-CA" or "EN-us" as a language we have, else null. */
export const asLanguage = (value: unknown): Language | null => {
  const prefix = typeof value === "string" ? value.toLowerCase().split("-")[0] : "";
  return prefix === "en" || prefix === "fr" ? prefix : null;
};

/** The `lang=` of an address ("?lang=fr"), as the website's links send it. */
export const languageFromLink = (search: string): Language | null => {
  try {
    return asLanguage(new URLSearchParams(search).get("lang"));
  } catch {
    return null;
  }
};

/** The account's choice, else a link's, else this browser's saved choice, else the browser's language. */
export const resolveLanguage = (input: {
  account?: unknown;
  link?: unknown;
  stored?: unknown;
  browser?: unknown;
}): Language => {
  return asLanguage(input.account) || asLanguage(input.link) || asLanguage(input.stored) || asLanguage(input.browser) || "en";
};

export const storedLanguage = (): Language | null => {
  try {
    return asLanguage(localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
};

export const storeLanguage = (language: Language) => {
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
};
