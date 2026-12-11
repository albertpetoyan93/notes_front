import { Button } from "antd";
import { useCallback, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { RecoveryKeyStep } from "../settings/EncryptionSection";
import { takeNewAccountRecovery, peekNewAccountRecovery } from "../../utils/newAccount";
import { AuthFrame } from "./AuthPanel";
import { returnPath } from "../../utils/keevoReturn";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

// Right after creating an account: the recovery key, shown once. The vault
// opens only after the person confirms they saved it.
const RecoveryKeyPage = () => {
  const navigate = useNavigate();
  const [pending] = useState(peekNewAccountRecovery);
  const [confirmed, setConfirmed] = useState(false);
  const onConfirmed = useCallback((value: boolean) => setConfirmed(value), []);

  if (!pending) return <Navigate to="/" replace />;

  return (
    <AuthFrame languageSwitch={false}>
      <h1 className="auth-title">{t("saveYourRecoveryKey")}</h1>
      <p className="auth-note">
        {t("yourVaultIsEncryptedWith")}
      </p>
      <RecoveryKeyStep recoveryKey={pending.recoveryKey} email={pending.email} onConfirmed={onConfirmed} />
      <Button
        className="auth-submit"
        type="primary"
        block
        style={{ marginTop: 20 }}
        disabled={!confirmed}
        onClick={() => {
          takeNewAccountRecovery();
          navigate(returnPath() || "/");
        }}
      >
        {t("openMyVault")}
      </Button>
    </AuthFrame>
  );
};

export default RecoveryKeyPage;
