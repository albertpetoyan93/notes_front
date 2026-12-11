import { ChromeOutlined, ClockCircleOutlined, LockOutlined } from "@ant-design/icons";
import { Button, Select, message } from "antd";
import { useState } from "react";
import axios from "../../configs/axios";
import { useAuthStore } from "../../store/authStore";
import {
  AUTO_LOCK_CHOICES,
  DEFAULT_AUTO_LOCK_MINUTES,
  EXTENSION_AUTO_LOCK_CHOICES,
  autoLockLabel,
  durationLabel,
  lockVault,
} from "../../utils/autoLock";
import i18n from "../../i18n";
import { days } from "../../i18n/count";

const t = i18n.getFixedT(null, "settings");

const DEFAULT_EXTENSION_AUTO_LOCK_MINUTES = 360;

// How long a vault app sign-in lasts without use (the server's WEB_SESSION_HOUR_CHOICES).
const WEB_SESSION_CHOICES = [
  {
    value: 12,
    get label() {
      return t("hoursChoice", { count: 12 });
    },
  },
  {
    value: 24,
    get label() {
      return t("hoursChoice", { count: 24 });
    },
  },
  {
    value: 72,
    get label() {
      return days(3);
    },
  },
  {
    value: 168,
    get label() {
      return days(7);
    },
  },
  {
    value: 336,
    get label() {
      return days(14);
    },
  },
];
const DEFAULT_WEB_SESSION_HOURS = 12;
const webSessionLabel = (hours: number) =>
  WEB_SESSION_CHOICES.find((choice) => choice.value === hours)?.label ?? t("hoursChoice", { count: 12 });

// How long the vault app and the browser extension may sit idle before they
// lock. Saved on the account; a company can require a shorter time for both.
const AutoLockSection = () => {
  const { me, setStore } = useAuthStore();
  const vaultMinutes: number = me?.autoLockMinutes ?? DEFAULT_AUTO_LOCK_MINUTES;
  const extensionMinutes: number =
    me?.extensionAutoLockMinutes ?? DEFAULT_EXTENSION_AUTO_LOCK_MINUTES;
  const limit: number | null = me?.autoLockLimit ?? null;
  const webSessionHours: number = me?.webSessionHours ?? DEFAULT_WEB_SESSION_HOURS;
  const maxSessionDays: number | null = me?.maxSessionDays ?? null;
  const [saving, setSaving] = useState<"vault" | "extension" | "session" | null>(null);

  const choose = async (which: "vault" | "extension" | "session", value: number) => {
    setSaving(which);
    try {
      const body =
        which === "vault"
          ? { autoLockMinutes: value }
          : which === "extension"
            ? { extensionAutoLockMinutes: value }
            : { webSessionHours: value };
      const { data } = await axios.patch("/api/auth/settings", body);
      setStore({
        me: {
          ...me,
          autoLockMinutes: data.autoLockMinutes ?? me?.autoLockMinutes,
          extensionAutoLockMinutes:
            data.extensionAutoLockMinutes ?? me?.extensionAutoLockMinutes,
          webSessionHours: data.webSessionHours ?? me?.webSessionHours,
        },
      });
      if (which === "session") {
        message.success(t("youStaySignedInFor", { value: webSessionLabel(value) }));
        return;
      }
      const label = autoLockLabel(value).toLowerCase();
      message.success(
        value
          ? which === "vault"
            ? t("vaultAppLocksWithoutActivity", { label })
            : t("extensionLocksWithoutActivity", { label })
          : which === "vault"
            ? t("vaultAppAutoLockIs")
            : t("extensionAutoLockIsOff")
      );
    } catch (error: any) {
      message.error(error?.message || t("couldNotSaveTheSetting"));
    } finally {
      setSaving(null);
    }
  };

  const toOptions = (choices: readonly number[]) =>
    choices.map((value) => ({
      value,
      label: autoLockLabel(value),
      disabled: !!limit && (value === 0 || value > limit),
    }));
  const options = toOptions(AUTO_LOCK_CHOICES);
  const extensionOptions = toOptions(EXTENSION_AUTO_LOCK_CHOICES);

  const companyNote = limit
    ? t("companyRequires", { time: durationLabel(limit) })
    : "";

  return (
    <section className="security-section">
      <h2>{t("autoLock")}</h2>
      <p className="security-section-note">
        {t("afterAWhileWithoutActivity")}
      </p>
      <div className="manage-list">
        <div className="manage-row">
          <span className="manage-icon">
            <LockOutlined />
          </span>
          <div className="manage-main">
            <strong>{t("vaultApp")}</strong>
            <span>
              {vaultMinutes
                ? t("withoutActivityInTheWeb", { value: autoLockLabel(vaultMinutes) })
                : t("offTheVaultAppStays")}
              {companyNote}
            </span>
          </div>
          <div className="manage-actions">
            <Select
              value={vaultMinutes}
              onChange={(value) => choose("vault", value)}
              loading={saving === "vault"}
              disabled={!!saving}
              style={{ width: 160 }}
              aria-label={t("vaultAppLockWhenIdle")}
              options={options}
            />
            <Button icon={<LockOutlined />} onClick={() => lockVault()}>
              {t("lockNow")}
            </Button>
          </div>
        </div>
        <div className="manage-row">
          <span className="manage-icon">
            <ChromeOutlined />
          </span>
          <div className="manage-main">
            <strong>{t("browserExtension")}</strong>
            <span>
              {extensionMinutes
                ? t("withoutActivityInTheBrowser", { value: autoLockLabel(extensionMinutes) })
                : t("offTheExtensionStaysOpen")}
              {companyNote}
            </span>
          </div>
          <div className="manage-actions">
            <Select
              value={extensionMinutes}
              onChange={(value) => choose("extension", value)}
              loading={saving === "extension"}
              disabled={!!saving}
              style={{ width: 160 }}
              aria-label={t("extensionLockWhenIdle")}
              options={extensionOptions}
            />
          </div>
        </div>
        <div className="manage-row">
          <span className="manage-icon">
            <ClockCircleOutlined />
          </span>
          <div className="manage-main">
            <strong>{t("staySignedIn")}</strong>
            <span>
              {t("theVaultAppSignsYou", { value: webSessionLabel(webSessionHours) })}
              {maxSessionDays
                ? maxSessionDays === 1
                  ? t("alsoSignsOutDaily")
                  : t("alsoSignsOutEvery", { time: days(maxSessionDays) })
                : ""}
            </span>
          </div>
          <div className="manage-actions">
            <Select
              value={webSessionHours}
              onChange={(value) => choose("session", value)}
              loading={saving === "session"}
              disabled={!!saving}
              style={{ width: 160 }}
              aria-label={t("staySignedInFor")}
              options={WEB_SESSION_CHOICES}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default AutoLockSection;
