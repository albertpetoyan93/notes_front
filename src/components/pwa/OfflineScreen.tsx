import { DisconnectOutlined } from "@ant-design/icons";
import { Button } from "antd";
import { BrandLockup } from "../header/LeftHeader";
import "../lock/LockScreen.scss";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "shell");

// Opening the app with no connection: say so, instead of asking to sign in.
const OfflineScreen = ({ onRetry }: { onRetry: () => void }) => (
  <div className="lock-screen" role="status">
    <div className="lock-card">
      <div className="lock-brand">
        <BrandLockup />
      </div>
      <span className="lock-icon" aria-hidden="true">
        <DisconnectOutlined />
      </span>
      <h1 className="display-font">{t("youreOffline")}</h1>
      <p className="lock-note">
        {t("2keevoKeepsYourVaultOn")}
      </p>
      <Button type="primary" size="large" block onClick={onRetry}>
        {t("tryAgain")}
      </Button>
    </div>
  </div>
);

export default OfflineScreen;
