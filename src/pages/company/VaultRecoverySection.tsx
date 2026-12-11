import { SafetyCertificateOutlined } from "@ant-design/icons";
import { Alert, Button, Modal, Select, Spin, Tag, message } from "antd";
import { useCallback, useEffect, useState } from "react";
import { useAuthStore } from "../../store/authStore";
import {
  WAIT_CHOICES,
  disableRecovery,
  enableRecovery,
  recoveryStatus,
  updateRecoverySettings,
  type RecoveryStatus,
} from "../../utils/companyRecovery";
import RecoveryRequestsPanel from "./RecoveryRequestsPanel";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "company");

const waitLabel = (hours: number) => (hours === 0 ? t("noWaitSmallTeams") : t("waitHours", { count: hours }));
const waitOptions = WAIT_CHOICES.map((hours) => ({
  value: hours,
  get label() {
    return waitLabel(hours);
  },
}));

/**
 * Vault recovery (ADR-001): custodians can give someone a company vault's key
 * when nobody who holds it can, after a request, a second custodian's approval
 * and a waiting period. Never anyone's personal items.
 */
const VaultRecoverySection = ({
  companyId,
  isOwner,
  collections,
  members,
}: {
  companyId: number;
  isOwner: boolean;
  collections: { id: number; name: string }[];
  members: { userId: number; email: string; e2eEnabled?: boolean }[];
}) => {
  const myId = Number(useAuthStore((state) => state.me?.id));
  const [status, setStatus] = useState<RecoveryStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [turningOn, setTurningOn] = useState(false);
  const [editingCustodians, setEditingCustodians] = useState(false);
  const [second, setSecond] = useState<number | null>(null);
  const [wait, setWait] = useState(24);
  const [custodianIds, setCustodianIds] = useState<number[]>([]);

  const load = useCallback(async () => {
    try {
      setStatus(await recoveryStatus(companyId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [companyId]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      await load();
      message.success(done);
      return true;
    } catch (error: any) {
      message.error(error?.message || t("somethingWentWrongTryAgain"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (failed) return null;
  if (!status) {
    return (
      <section className="manage-card">
        <Spin />
      </section>
    );
  }

  const others = (status.candidates || []).filter((person) => person.userId !== myId);

  const turnOn = async () => {
    if (!second) {
      message.warning(t("chooseASecondCustodian"));
      return;
    }
    if (await run(() => enableRecovery(companyId, [second], wait), t("vaultRecoveryIsOn"))) setTurningOn(false);
  };

  const saveCustodians = async () => {
    if (custodianIds.length < 2) {
      message.warning(t("keepAtLeastTwoCustodians"));
      return;
    }
    if (await run(() => updateRecoverySettings(companyId, { custodianIds }), t("custodiansSaved"))) setEditingCustodians(false);
  };

  const turnOff = () =>
    Modal.confirm({
      title: t("turnOffVaultRecovery"),
      content:
        t("everyRecoveryCopyIsDeleted"),
      okText: t("turnItOff"),
      okButtonProps: { danger: true },
      onOk: () => run(() => disableRecovery(companyId), t("vaultRecoveryIsOff")),
    });

  return (
    <section className="manage-card policy-card">
      <h2>
        <SafetyCertificateOutlined />{" "}{t("vaultRecovery")}
      </h2>
      {!status.enabled ? (
        <>
          <p className="policy-intro">
            {t("vaultRecoveryIsOffIf")}
          </p>
          {isOwner && (
            <Button
              type="primary"
              onClick={() => {
                setSecond(null);
                setWait(24);
                setTurningOn(true);
              }}
            >
              {t("turnOnVaultRecovery")}
            </Button>
          )}
          <RecoveryRequestsPanel
            companyId={companyId}
            isCustodian={false}
            holdsKey={false}
            collections={collections}
            members={members}
            recoverableVaultIds={[]}
            readOnly
          />
        </>
      ) : (
        <>
          <p className="policy-intro">
            {t("custodiansCanRecoverACompany")}
          </p>
          {status.keyLost && (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 12 }}
              message={t("noCustodianHoldsTheRecovery")}
              description={t("recoveriesCantRunTheOwner")}
            />
          )}
          <div className="policy-row">
            <div className="policy-main">
              <strong>{t("custodians")}</strong>
              <span>
                {status.custodians.map((person) => (
                  <Tag key={person.userId}>{person.email}</Tag>
                ))}
                {status.custodians.length < 2 && t("nameASecondCustodianA")}
                {status.inactiveCustodians?.length > 0 &&
                  t("noLongerCountedNotAn", { value: status.inactiveCustodians
                    .map((person) => person.email)
                    .join(", ") })}
              </span>
            </div>
            {isOwner && (
              <Button
                size="small"
                onClick={() => {
                  setCustodianIds(status.custodians.map((person) => person.userId));
                  setEditingCustodians(true);
                }}
              >
                {t("change")}
              </Button>
            )}
          </div>
          <div className="policy-row">
            <div className="policy-main">
              <strong>{t("waitingPeriod")}</strong>
              <span>{t("timeBetweenARecoverysApproval")}</span>
            </div>
            <Select
              value={status.waitHours}
              disabled={!isOwner || busy}
              onChange={(value) => run(() => updateRecoverySettings(companyId, { waitHours: value }), t("waitingPeriodSaved"))}
              style={{ width: 190 }}
              aria-label={t("waitingPeriod")}
              options={waitOptions}
            />
          </div>
          {isOwner && (
            <Button danger size="small" onClick={turnOff} disabled={busy}>
              {t("turnOff")}
            </Button>
          )}
          <RecoveryRequestsPanel
            companyId={companyId}
            isCustodian={status.iAmCustodian}
            holdsKey={status.holdsKey}
            collections={collections}
            members={members}
            recoverableVaultIds={status.recoverableVaultIds || []}
          />
        </>
      )}

      <Modal
        title={t("turnOnVaultRecovery")}
        open={turningOn}
        okText={t("turnItOn")}
        confirmLoading={busy}
        onOk={turnOn}
        onCancel={() => setTurningOn(false)}
        destroyOnHidden
      >
        <p>
          {t("custodiansCanRecoverAVault")}
        </p>
        <p>{t("youAreACustodianName")}</p>
        {others.length ? (
          <Select
            style={{ width: "100%" }}
            placeholder={t("secondCustodian")}
            value={second ?? undefined}
            onChange={setSecond}
            options={others.map((person) => ({ value: person.userId, label: person.email }))}
          />
        ) : (
          <p className="policy-intro">
            {t("nobodyElseCanBeA")}
          </p>
        )}
        <p style={{ marginTop: 12 }}>{t("waitingPeriod2")}</p>
        <Select style={{ width: "100%" }} value={wait} onChange={setWait} options={waitOptions} />
      </Modal>

      <Modal
        title={t("custodians")}
        open={editingCustodians}
        okText={t("save")}
        confirmLoading={busy}
        onOk={saveCustodians}
        onCancel={() => setEditingCustodians(false)}
        destroyOnHidden
      >
        <p>
          {t("atLeastTwoOwnersOr")}
        </p>
        <Select
          mode="multiple"
          style={{ width: "100%" }}
          value={custodianIds}
          onChange={setCustodianIds}
          options={(status.candidates || []).map((person) => ({ value: person.userId, label: person.email }))}
        />
      </Modal>
    </section>
  );
};

export default VaultRecoverySection;
