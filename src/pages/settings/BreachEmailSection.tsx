import { AlertOutlined } from "@ant-design/icons";
import { App, Switch } from "antd";
import { useEffect, useState } from "react";
import { fetcherGet, fetcherPut } from "../../configs/axios";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "settings");

// Breach alerts, phase 3 (docs/features/breach-alerts.md): the opt-in weekly breach email.
const BreachEmailSection = () => {
  const { message } = App.useApp();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetcherGet("/api/breach-digest")
      .then((data) => setEnabled(!!data?.enabled))
      .catch(() => setEnabled(false));
  }, []);

  const change = async (next: boolean) => {
    setSaving(true);
    try {
      await fetcherPut("/api/breach-digest", { enabled: next });
      setEnabled(next);
      message.success(next ? t("youllGetAnEmailWhen") : t("breachEmailsTurnedOff"));
    } catch {
      message.error(t("couldNotSaveTryAgain"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="security-section">
      <h2>{t("breachAlerts")}</h2>
      <p className="security-section-note">
        {t("yourVaultAlwaysWarnsYou")}
      </p>
      <div className="manage-list">
        <div className="manage-row">
          <span className="manage-icon">
            <AlertOutlined />
          </span>
          <div className="manage-main">
            <strong>{t("emailMeAboutBigBreaches")}</strong>
            <span>
              {t("atMostOnceAWeek")}
            </span>
          </div>
          <div className="manage-actions">
            <Switch
              checked={!!enabled}
              loading={enabled === null || saving}
              onChange={change}
              aria-label={t("emailMeAboutBigBreaches")}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default BreachEmailSection;
