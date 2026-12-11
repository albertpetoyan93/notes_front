import { BankOutlined, PlusOutlined, SwapOutlined, UserOutlined } from "@ant-design/icons";
import { Dropdown, Input, Modal, message } from "antd";
import { newCompanyNotice, twoFactorWays } from "../../utils/companyTwoFactor";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "../../configs/axios";
import { CompanySummary, useCompanyStore } from "../../store/companyStore";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "shell");

const roleText = {
  get owner() {
    return t("roleOwner");
  },
  get admin() {
    return t("roleAdmin");
  },
  get member() {
    return t("roleMember");
  },
};

export const RoleMark = ({ company }: { company: CompanySummary }) => {
  const kind = company.memberStatus === "invited" ? "invite" : company.role;
  const label = company.memberStatus === "invited" ? t("roleInvite") : roleText[company.role];
  return <span className={`company-role ${kind}`}>{label}</span>;
};

// The card at the top of the sidebar: which vault is open, and a menu to switch or create one.
const VaultSwitcher = ({ companyId }: { companyId: number | null }) => {
  const navigate = useNavigate();
  const companies = useCompanyStore((state) => state.companies);
  const [menuOpen, setMenuOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const current = companies.find((company) => company.id === companyId);

  const choose = (value: string) => {
    setMenuOpen(false);
    navigate(value === "personal" ? "/notes" : `/company/${value}`);
  };

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      message.warning(t("enterACompanyName"));
      return;
    }
    setSaving(true);
    try {
      const response = await axios.post("/api/companies", { name: trimmed });
      useCompanyStore.setState((state) => ({
        companies: [...state.companies, response.data],
      }));
      setName("");
      setCreateOpen(false);
      message.success(t("companyCreated"));
      const notice = newCompanyNotice(response.data?.policies);
      if (notice) message.info({ content: notice, duration: 10 });
      navigate(`/company/${response.data.id}`);
    } catch (error: any) {
      message.error(error?.message || t("couldNotCreateTheCompany"));
    } finally {
      setSaving(false);
    }
  };

  const title = current ? current.name : t("personalVaultName");
  const kind = current ? t("teamVault", { value: roleText[current.role] }) : t("personalVault");

  return (
    <>
      <Dropdown
        trigger={["click"]}
        open={menuOpen}
        onOpenChange={setMenuOpen}
        dropdownRender={() => (
          <div className="vault-menu" role="menu">
            <div className="vault-menu-heading">{t("vaults")}</div>
            <button
              type="button"
              role="menuitem"
              className={current ? "" : "active"}
              onClick={() => choose("personal")}
            >
              <UserOutlined />
              <span className="vault-menu-name">{t("personal")}</span>
            </button>
            {companies.map((company) => (
              <button
                key={company.id}
                type="button"
                role="menuitem"
                className={current?.id === company.id ? "active" : ""}
                onClick={() => choose(String(company.id))}
              >
                <BankOutlined />
                <span className="vault-menu-name">{company.name}</span>
                <RoleMark company={company} />
              </button>
            ))}
            <div className="vault-menu-divider" />
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                setCreateOpen(true);
              }}
            >
              <PlusOutlined />
              <span className="vault-menu-name">{t("createCompany")}</span>
            </button>
          </div>
        )}
      >
        <button type="button" className="vault-switch" aria-label={t("vaultSwitchVault", { title })}>
          <span className="vault-tile display-font">{title.trim().charAt(0).toUpperCase()}</span>
          <span className="vault-text">
            <span className="vault-name">{title}</span>
            <span className="vault-kind">{kind}</span>
          </span>
          <SwapOutlined className="vault-caret" />
        </button>
      </Dropdown>
      <Modal
        title={t("createCompany")}
        open={createOpen}
        okText={t("create")}
        confirmLoading={saving}
        onOk={create}
        onCancel={() => {
          setName("");
          setCreateOpen(false);
        }}
        destroyOnClose
      >
        <Input
          autoFocus
          maxLength={100}
          placeholder={t("companyName")}
          value={name}
          onChange={(event) => setName(event.target.value)}
          onPressEnter={create}
        />
        <p className="vault-create-note">
          {t("membersWillNeedToOpen", { TWO_FACTOR_WAYS: twoFactorWays() })}
        </p>
      </Modal>
    </>
  );
};

export default VaultSwitcher;
