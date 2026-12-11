import { useTranslation } from "react-i18next";
import LanguageSwitch from "../../components/LanguageSwitch";
import { frenchEnabled } from "../../i18n/language";

const LanguageSection = () => {
  const { t } = useTranslation("common");
  if (!frenchEnabled()) return null;
  return (
    <section className="security-section">
      <h2>{t("language")}</h2>
      <LanguageSwitch />
    </section>
  );
};

export default LanguageSection;
