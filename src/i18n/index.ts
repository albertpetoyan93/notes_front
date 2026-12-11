import i18n from "i18next";
import { initReactI18next } from "react-i18next";

// Every file under locales/<language>/<namespace>.json, bundled with the app.
const files = import.meta.glob("./locales/*/*.json", { eager: true, import: "default" }) as Record<string, object>;

const resources: Record<string, Record<string, object>> = {};
for (const [path, content] of Object.entries(files)) {
  const [language, file] = path.split("/").slice(-2);
  (resources[language] ||= {})[file.replace(".json", "")] = content;
}

// Starts in English; startLanguage() (apply.ts) picks the person's language.
i18n.use(initReactI18next).init({
  resources,
  lng: "en",
  fallbackLng: "en",
  defaultNS: "common",
  initAsync: false,
  interpolation: { escapeValue: false },
});

export default i18n;
