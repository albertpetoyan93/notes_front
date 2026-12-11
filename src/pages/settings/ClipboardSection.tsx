import { CopyOutlined } from "@ant-design/icons";
import { Button, Select, Tag } from "antd";
import { useEffect, useState } from "react";
import {
  CLEAR_OPTIONS,
  clearLabel,
  clipboardReadPermission,
  getClearSeconds,
  requestClipboardRead,
  setClearSeconds,
} from "../../utils/clipboardClear";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "settings");

// How long a copied password or code stays on the clipboard. Saved in this browser.
const ClipboardSection = () => {
  const [seconds, setSeconds] = useState(getClearSeconds);
  const [permission, setPermission] = useState<PermissionState | "unsupported" | null>(null);

  useEffect(() => {
    clipboardReadPermission().then(setPermission);
  }, []);

  const choose = (value: number) => {
    setSeconds(value);
    setClearSeconds(value);
  };

  return (
    <section className="security-section">
      <h2>{t("clipboard")}</h2>
      <p className="security-section-note">
        {t("copiedPasswordsCodesAndCard")}
      </p>
      <div className="manage-list">
        <div className="manage-row">
          <span className="manage-icon">
            <CopyOutlined />
          </span>
          <div className="manage-main">
            <strong>{t("clearCopiedSecrets")}</strong>
            <span>
              {seconds
                ? t("afterSavedInThisBrowser", { value: clearLabel(seconds) })
                : t("offCopiedSecretsStayUntil")}
            </span>
          </div>
          <div className="manage-actions">
            <Select
              value={seconds}
              onChange={choose}
              style={{ width: 130 }}
              aria-label={t("clearCopiedSecretsAfter")}
              options={CLEAR_OPTIONS.map((value) => ({
                value,
                label: value ? t("after", { value: clearLabel(value) }) : t("off"),
              }))}
            />
          </div>
        </div>

        {seconds > 0 && permission !== null && permission !== "unsupported" && (
          <div className="manage-row">
            <span className="manage-icon">
              <CopyOutlined />
            </span>
            <div className="manage-main">
              <strong>
                {t("clearAfterYouSwitchApps")}{" "}
                {permission === "granted" ? <Tag color="green">{t("on")}</Tag> : <Tag>{t("off")}</Tag>}
              </strong>
              <span>
                {permission === "granted"
                  ? t("whenYouComeBackTo")
                  : permission === "denied"
                    ? t("blockedInThisBrowserAllow")
                    : t("browsersOnlyLet2keevoClear")}
              </span>
            </div>
            {permission === "prompt" && (
              <div className="manage-actions">
                <Button onClick={() => requestClipboardRead().then(setPermission)}>{t("allow")}</Button>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};

export default ClipboardSection;
