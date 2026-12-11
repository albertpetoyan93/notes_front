import i18n from "../i18n";

// "Chrome on Windows" from a user-agent string. Good enough to recognise your own devices.
export const browserAndOs = (userAgent?: string | null) => {
  const ua = userAgent || "";
  const browser = /Edg\//.test(ua)
    // i18n-ignore: product names
    ? "Edge"
    : /OPR\//.test(ua)
      // i18n-ignore: product names
      ? "Opera"
      : /Firefox\//.test(ua)
        // i18n-ignore: product names
        ? "Firefox"
        : /Chrome\//.test(ua)
          // i18n-ignore: product names
          ? "Chrome"
          : /Safari\//.test(ua)
            // i18n-ignore: product names
            ? "Safari"
            : "";
  const os = /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      // i18n-ignore: product names
      ? "Android"
      : /Mac OS X/.test(ua)
        ? "macOS"
        : /Windows/.test(ua)
          // i18n-ignore: product names
          ? "Windows"
          : /Linux/.test(ua)
            // i18n-ignore: product names
            ? "Linux"
            : "";
  if (browser && os) return i18n.t("common:browserOnOs", { browser, os });
  return browser || os || "";
};

export const isPhoneAgent = (userAgent?: string | null) =>
  /iPhone|iPad|Android/.test(userAgent || "");
