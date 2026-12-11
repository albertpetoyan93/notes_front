import { CheckOutlined } from "@ant-design/icons";
import { Button, Modal, message } from "antd";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useBillingStore } from "../../store/billingStore";
import { useVaultStore } from "../../store/vaultStore";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "billing");

const premiumFeatures = () => [
  t("unlimitedCollections"),
  t("shareWithAsManyPeople"),
  t("sharesThatEndOnADate"),
  t("passwordHealthWeakReused"),
];

// Opens when the server says a plan limit was reached (or a Premium feature is picked).
const UpgradeModal = () => {
  const navigate = useNavigate();
  const upgrade = useBillingStore((state) => state.upgrade);
  const billing = useBillingStore((state) => state.billing);
  const closeUpgrade = useBillingStore((state) => state.closeUpgrade);
  const startTrial = useBillingStore((state) => state.startTrial);
  const refreshVault = useVaultStore((state) => state.refresh);
  const [busy, setBusy] = useState(false);
  const canTrial = billing?.trials.premium ?? false;

  const trial = async () => {
    setBusy(true);
    try {
      await startTrial("premium");
      closeUpgrade();
      refreshVault();
      message.success(t("premiumIsOnFor14"));
    } catch (error: any) {
      message.error(error?.message || t("couldNotStartTheTrial"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!upgrade}
      onCancel={closeUpgrade}
      title={t("upgradeToPremium")}
      className="upgrade-modal"
      footer={[
        <Button
          key="plans"
          onClick={() => {
            closeUpgrade();
            navigate("/settings/billing");
          }}
        >
          {t("seePlans")}
        </Button>,
        canTrial ? (
          <Button key="trial" type="primary" loading={busy} onClick={trial}>
            {t("tryPremiumFreeFor14")}
          </Button>
        ) : null,
      ]}
    >
      {upgrade?.message && <p className="upgrade-reason">{upgrade.message}</p>}
      <ul className="upgrade-list">
        {premiumFeatures().map((item) => (
          <li key={item}>
            <CheckOutlined /> {item}
          </li>
        ))}
      </ul>
      <p className="upgrade-note">
        {canTrial
          ? t("noCardNeededForThe")
          : t("from250AMonth")}
      </p>
    </Modal>
  );
};

export default UpgradeModal;
