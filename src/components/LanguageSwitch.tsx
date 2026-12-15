import { CheckOutlined, DownOutlined, GlobalOutlined } from "@ant-design/icons";
import { Dropdown } from "antd";
import { useTranslation } from "react-i18next";
import { chooseLanguage, useLanguage } from "../i18n/apply";
import { type Language } from "../i18n/language";
import { useAuthStore } from "../store/authStore";
import "./LanguageSwitch.scss";

// Each language is named in its own language, so these are never translated.
const OPTIONS: { value: Language; label: string }[] = [
  { value: "en", label: "English" }, // i18n-ignore: a language's own name
  { value: "fr", label: "Français" }, // i18n-ignore: a language's own name
];

/** A globe with the current language's code; the menu lists each language in its own name. */
const LanguageSwitch = ({ className }: { className?: string }) => {
  const { t } = useTranslation("common");
  const language = useLanguage();
  const me = useAuthStore((state) => state.me);
  const current = OPTIONS.find((option) => option.value === language) ?? OPTIONS[0];

  const choose = (value: Language) => {
    if (value === language) return;
    if (me) useAuthStore.getState().setStore({ me: { ...me, locale: value } });
    chooseLanguage(value, !!me);
  };

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      overlayClassName="language-menu"
      menu={{
        selectable: true,
        selectedKeys: [language],
        onClick: ({ key }) => choose(key as Language),
        items: OPTIONS.map((option) => ({
          key: option.value,
          label: <span lang={option.value}>{option.label}</span>,
          icon: <CheckOutlined className={option.value === language ? "" : "language-menu-unchecked"} />,
        })),
      }}
    >
      <button
        type="button"
        className={["language-btn", className].filter(Boolean).join(" ")}
        aria-label={`${t("language")}: ${current.label}`}
      >
        <GlobalOutlined />
        <span className="language-btn-code">{current.value.toUpperCase()}</span>
        <DownOutlined className="language-btn-caret" />
      </button>
    </Dropdown>
  );
};

export default LanguageSwitch;
