import { Segmented } from "antd";
import { chooseLanguage, useLanguage } from "../i18n/apply";
import { frenchEnabled, type Language } from "../i18n/language";
import { useAuthStore } from "../store/authStore";

// Each language is named in its own language, so these are never translated.
const OPTIONS: { value: Language; label: string }[] = [
  { value: "en", label: "English" }, // i18n-ignore: a language's own name
  { value: "fr", label: "Français" }, // i18n-ignore: a language's own name
];

const LanguageSwitch = ({ className }: { className?: string }) => {
  const language = useLanguage();
  const me = useAuthStore((state) => state.me);
  if (!frenchEnabled()) return null;

  const choose = (value: Language) => {
    if (me) useAuthStore.getState().setStore({ me: { ...me, locale: value } });
    chooseLanguage(value, !!me);
  };

  return <Segmented className={className} size="small" options={OPTIONS} value={language} onChange={choose} />;
};

export default LanguageSwitch;
