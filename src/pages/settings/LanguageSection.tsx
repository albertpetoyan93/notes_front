import { useTranslation } from "react-i18next";
import LanguageSwitch from "../../components/LanguageSwitch";

const LanguageSection = () => {
  const { t } = useTranslation("common");
  return (
    <section className="security-section">
      <h2>{t("language")}</h2>
      <LanguageSwitch />
    </section>
  );
};

export default LanguageSection;
