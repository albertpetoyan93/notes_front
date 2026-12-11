import i18n from "./index";
import { asLanguage } from "./language";

/** The browser's own variant of the app's language ("en-US", "fr-CA"), else en-GB or fr-FR. */
export const formatLocale = () => {
  const language = asLanguage(i18n.language) || "en";
  const browser = typeof navigator === "undefined" ? "" : navigator.language;
  if (asLanguage(browser) === language) return browser;
  return language === "fr" ? "fr-FR" : "en-GB";
};

type DateInput = Date | string | number;

export const formatDate = (value: DateInput, options?: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleDateString(formatLocale(), options);

export const formatDateTime = (value: DateInput, options?: Intl.DateTimeFormatOptions) =>
  new Date(value).toLocaleString(formatLocale(), options);

export const formatNumber = (value: number, options?: Intl.NumberFormatOptions) =>
  value.toLocaleString(formatLocale(), options);
