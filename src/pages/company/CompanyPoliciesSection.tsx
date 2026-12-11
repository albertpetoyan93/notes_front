import { ClockCircleOutlined, KeyOutlined, LockOutlined, SafetyOutlined } from "@ant-design/icons";
import { Alert, Modal, Select, Spin, Switch, message } from "antd";
import { twoFactorWays } from "../../utils/companyTwoFactor";
import { useCallback, useEffect, useState } from "react";
import { fetcherGet, fetcherPut } from "../../configs/axios";
import { useCompanyStore, type CompanyPolicies } from "../../store/companyStore";
import i18n from "../../i18n";
import { plural } from "../../i18n/count";

const t = i18n.getFixedT(null, "company");

interface PoliciesResponse {
  policies: CompanyPolicies;
  without2fa: { id: number; name: string; email: string }[];
}

const options = (values: number[], label: (value: number) => string) => [
  { value: 0, label: t("noRule") },
  ...values.map((value) => ({ value, label: label(value) })),
];

// Security rules for everyone in the company. Owners and admins only.
const CompanyPoliciesSection = ({ companyId }: { companyId: number }) => {
  const loadCompanies = useCompanyStore((state) => state.load);
  const [data, setData] = useState<PoliciesResponse | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetcherGet(`/api/companies/${companyId}/policies`));
    } catch (error: any) {
      message.error(error?.message || t("couldNotLoadThePolicies"));
    }
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (change: Partial<CompanyPolicies>) => {
    if (!data) return;
    setSaving(true);
    try {
      const next = await fetcherPut(`/api/companies/${companyId}/policies`, {
        ...data.policies,
        ...change,
      });
      setData(next);
      loadCompanies();
      message.success(t("policySaved"));
    } catch (error: any) {
      message.error(error?.message || t("couldNotSaveThePolicy"));
    } finally {
      setSaving(false);
    }
  };

  const toggle2fa = (on: boolean) => {
    if (!data) return;
    if (!on || !data.without2fa.length) {
      save({ require2fa: on });
      return;
    }
    Modal.confirm({
      title: t("requireTwoFactorSignIn"),
      content: (
        <>
          <p>
            {t("membersWithout2fa", { count: data.without2fa.length, ways: twoFactorWays() })}
          </p>
          <ul className="policy-people">
            {data.without2fa.map((person) => (
              <li key={person.id}>
                {person.name} <span>{person.email}</span>
              </li>
            ))}
          </ul>
        </>
      ),
      okText: t("requireIt"),
      onOk: () => save({ require2fa: true }),
    });
  };

  if (!data) {
    return (
      <section className="manage-card">
        <Spin />
      </section>
    );
  }
  const policies = data.policies;

  return (
    <section className="manage-card policy-card">
      <h2>{t("securityPolicies")}</h2>
      <p className="policy-intro">{t("rulesForEveryoneInThe")}</p>
      {!policies.require2fa && (
        <Alert
          className="policy-recommend"
          type="info"
          showIcon
          closable
          message={t("recommendedRequireTwoFactorSign")}
          description={t("membersWithoutItCantReceive")}
        />
      )}

      <div className="policy-row">
        <span className="policy-icon">
          <SafetyOutlined />
        </span>
        <div className="policy-main">
          <strong>{t("requireTwoFactorSignIn2")}</strong>
          <span>
            {t("anAuthenticatorAppOrA")}
            {!policies.require2fa && data.without2fa.length > 0
              ? t("dontUseItYet", { count: data.without2fa.length })
              : ""}
          </span>
        </div>
        <Switch
          checked={!!policies.require2fa}
          loading={saving}
          onChange={toggle2fa}
          aria-label={t("requireTwoFactorSignIn2")}
        />
      </div>

      <div className="policy-row">
        <span className="policy-icon">
          <KeyOutlined />
        </span>
        <div className="policy-main">
          <strong>{t("minimumPasswordLength")}</strong>
          <span>{t("forLoginsInCompanyCollections")}</span>
        </div>
        <Select
          value={policies.minPasswordLength || 0}
          disabled={saving}
          onChange={(value) => save({ minPasswordLength: value || null })}
          style={{ width: 150 }}
          aria-label={t("minimumPasswordLength")}
          options={options([8, 12, 16, 20], (value) => t("characters", { number: value }))}
        />
      </div>

      <div className="policy-row">
        <span className="policy-icon">
          <LockOutlined />
        </span>
        <div className="policy-main">
          <strong>{t("autoLockAtMostAfter")}</strong>
          <span>{t("membersVaultLocksAfterThis")}</span>
        </div>
        <Select
          value={policies.maxIdleMinutes || 0}
          disabled={saving}
          onChange={(value) => save({ maxIdleMinutes: value || null })}
          style={{ width: 150 }}
          aria-label={t("autoLockAtMostAfter")}
          options={options([5, 15, 30, 60], (value) => (value === 60 ? t("hours", { count: 1 }) : t("minutes", { count: value })))}
        />
      </div>

      <div className="policy-row">
        <span className="policy-icon">
          <ClockCircleOutlined />
        </span>
        <div className="policy-main">
          <strong>{t("signMembersInAgainAfter")}</strong>
          <span>{t("aSignInOlderThan")}</span>
        </div>
        <Select
          value={policies.maxSessionDays || 0}
          disabled={saving}
          onChange={(value) => save({ maxSessionDays: value || null })}
          style={{ width: 150 }}
          aria-label={t("signMembersInAgainAfter")}
          options={options([1, 7, 14, 30], (value) => plural(value, "day"))}
        />
      </div>
    </section>
  );
};

export default CompanyPoliciesSection;
