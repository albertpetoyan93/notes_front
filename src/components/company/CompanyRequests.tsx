import { Button, Space, message } from "antd";
import { useState } from "react";
import axios from "../../configs/axios";
import { useCompanyStore } from "../../store/companyStore";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "company");

const CompanyRequests = ({ compact = false }: { compact?: boolean }) => {
  const companies = useCompanyStore((state) => state.companies);
  const load = useCompanyStore((state) => state.load);
  const invites = companies.filter((company) => company.memberStatus === "invited");
  const [busyId, setBusyId] = useState<number | null>(null);

  if (!invites.length) return null;

  // Joining needs the link from the invite email (its token proves the inbox);
  // declining works here.
  const decline = async (companyId: number) => {
    setBusyId(companyId);
    try {
      await axios.post(`/api/companies/${companyId}/decline`);
      await load();
      message.success(t("inviteDeclined"));
    } catch (error: any) {
      message.error(error?.message || t("couldNotUpdateTheInvite"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={compact ? "company-requests compact" : "company-requests"}>
      {invites.map((company) => (
        <div key={company.id} className="company-request">
          <div className="company-request-copy">
            <strong>{company.name}</strong>
            <span>{t("youAreInvitedToThis")}</span>
          </div>
          <Space size={8}>
            <Button
              size="small"
              danger
              loading={busyId === company.id}
              onClick={() => decline(company.id)}
            >
              {t("decline")}
            </Button>
          </Space>
        </div>
      ))}
    </div>
  );
};

export default CompanyRequests;
