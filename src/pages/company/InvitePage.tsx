import { Button, Result, Spin } from "antd";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import axios from "../../configs/axios";
import { useAuthStore } from "../../store/authStore";
import { useCompanyStore } from "../../store/companyStore";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "company");

/**
 * The link in a company invite email (/invite?company=…&token=…). Joining needs
 * that single-use token, so only whoever reads the invited inbox can accept.
 * Signed out, the app signs in first and comes back here (next=).
 */
const InvitePage = () => {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const me = useAuthStore((state) => state.me);
  const companies = useCompanyStore((state) => state.companies);
  const loadCompanies = useCompanyStore((state) => state.load);
  const companyId = Number(params.get("company")) || null;
  const token = params.get("token") || "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  const company = companies.find((item) => item.id === companyId);

  if (!companyId || !token) {
    return (
      <Result
        status="warning"
        title={t("thisInviteLinkIsntComplete")}
        subTitle={t("openTheLinkFromYour")}
        extra={<Button onClick={() => navigate("/notes")}>{t("backToYourVault")}</Button>}
      />
    );
  }

  // Already in (e.g. the link opened twice).
  if (company?.memberStatus === "active") {
    return (
      <Result
        status="success"
        title={t("youreIn", { name: company.name })}
        extra={
          <Button type="primary" onClick={() => navigate(`/company/${company.id}`)}>
            {t("open2", { name: company.name })}
          </Button>
        }
      />
    );
  }

  const join = async () => {
    setBusy(true);
    setError("");
    try {
      await axios.post(`/api/companies/${companyId}/accept`, { token });
      await loadCompanies();
      navigate(`/company/${companyId}`, { replace: true });
    } catch (joinError: any) {
      setError(
        joinError?.response?.status === 404
          ? t("thisInviteIsntForOr", { value: me?.email || "this account" })
          : joinError?.message || t("couldNotJoinTheCompany")
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Result
      status="info"
      title={company ? t("join", { name: company.name }) : t("joinTheCompany")}
      subTitle={
        error ||
        t("youWereInvitedToA", { value: me?.email || "this account" })
      }
      icon={busy ? <Spin size="large" /> : undefined}
      extra={[
        <Button key="join" type="primary" loading={busy} onClick={join}>
          {t("join2")}
        </Button>,
        <Button key="back" onClick={() => navigate("/notes")}>
          {t("notNow")}
        </Button>,
      ]}
    />
  );
};

export default InvitePage;
