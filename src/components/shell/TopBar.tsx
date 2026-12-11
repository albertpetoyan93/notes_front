import { MenuOutlined, PlusOutlined, SearchOutlined } from "@ant-design/icons";
import { Button, Dropdown, Tooltip } from "antd";
import { Link } from "react-router-dom";
import { BrandLockup } from "../header/LeftHeader";
import RightHeader from "../header/RightHeader";
import useVaultNav from "../../hooks/useVaultNav";
import { useVaultStore } from "../../store/vaultStore";
import { CATEGORY_ORDER, categoryClass, categoryLabel } from "../../utils/noteCategory";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "shell");

const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K" /* i18n-ignore: key names */;

const NewItemButton = ({ companyId }: { companyId: number | null }) => {
  const nav = useVaultNav();
  const collections = useVaultStore((state) => state.collections);
  // In a company every note lives in a collection, so you need one you can edit.
  const blocked =
    !!companyId &&
    !collections.some((item) => item.permission === "owner" || item.permission === "edit");

  const button = (
    <Button type="primary" icon={<PlusOutlined />} disabled={blocked} aria-label={t("newItem")}>
      <span className="topbar-new-label">{t("newItem")}</span>
    </Button>
  );

  if (blocked) {
    return <Tooltip title={t("askAnAdminToShare")}>{button}</Tooltip>;
  }

  return (
    <Dropdown
      trigger={["click"]}
      placement="bottomRight"
      overlayClassName="new-item-menu"
      menu={{
        items: CATEGORY_ORDER.map((category) => ({
          key: category,
          label: categoryLabel(category),
          icon: <span className={`nav-dot ${categoryClass(category)}`} />,
          // Keep the open collection so the new item lands in it.
          onClick: () => nav.go({ new: category, collection: nav.collection || null }),
        })),
      }}
    >
      {button}
    </Dropdown>
  );
};

const TopBar = ({
  companyId,
  onMenu,
  onSearch,
}: {
  companyId: number | null;
  onMenu: () => void;
  onSearch: () => void;
}) => (
  <header className="topbar">
    <button type="button" className="icon-btn phone-only" aria-label={t("openNavigation")} onClick={onMenu}>
      <MenuOutlined />
    </button>
    <Link to="/notes" className="topbar-brand" aria-label={t("2keevoPersonalVault")}>
      <BrandLockup />
    </Link>
    <button
      type="button"
      className="topbar-search"
      onClick={onSearch}
      aria-label={t("searchTheVault")}
      aria-keyshortcuts="Control+K Meta+K"
    >
      <SearchOutlined />
      <span className="topbar-search-text">{t("searchTheVaultOrRun")}</span>
      <kbd>{shortcut}</kbd>
    </button>
    <div className="topbar-right">
      <NewItemButton companyId={companyId} />
      <RightHeader />
    </div>
  </header>
);

export default TopBar;
