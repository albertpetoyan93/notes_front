import {
  CheckCircleFilled,
  CheckOutlined,
  CopyOutlined,
  DownloadOutlined,
  LockOutlined,
  SafetyOutlined,
} from "@ant-design/icons";
import { Alert, Button, Checkbox, Input, Modal, Tag, message } from "antd";
import { useEffect, useState } from "react";
import { fetcherPost } from "../../configs/axios";
import { relockForPassword, replaceRecovery } from "../../crypto/account";
import { fingerprint } from "../../crypto/e2e";
import { useAuthStore } from "../../store/authStore";
import { useKeyStore } from "../../store/keyStore";
import dayjsExtra from "../../utils/dayjs";
import { masterPasswordProblems } from "../../utils/masterPassword";
import { masterKeysFor } from "../../utils/vaultKeys";
import "./RecoveryKeyStep.scss";
import { Trans } from "react-i18next";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "settings");

const downloadText = (name: string, text: string) => {
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
};

// The recovery key, shown once, and proof the person saved it.
export const RecoveryKeyStep = ({
  recoveryKey,
  email,
  onConfirmed,
}: {
  recoveryKey: string;
  email: string;
  onConfirmed: (confirmed: boolean) => void;
}) => {
  const [saved, setSaved] = useState(false);
  const [typed, setTyped] = useState("");
  const [copied, setCopied] = useState(false);
  const lastGroup = recoveryKey.slice(-4);
  const matches = typed.trim().toUpperCase() === lastGroup;
  const wrong = typed.trim().length === 4 && !matches;
  const groups = recoveryKey.split("-");

  useEffect(() => onConfirmed(saved && matches), [saved, matches, onConfirmed]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <div className="e2e-recovery">
      <div className="e2e-recovery-warning">
        <SafetyOutlined />
        <p>
          <Trans t={t} i18nKey="thisIsTheOnlyWay" components={{ strong: <strong />, strong2: <strong /> }} />
        </p>
      </div>

      <div className="e2e-recovery-box">
        <div className="e2e-recovery-key mono" aria-label={t("recoveryKey")}>
          {groups.map((group, index) => (
            <span className="e2e-recovery-group" key={index}>
              {group}
              {index < groups.length - 1 && <span className="e2e-recovery-sep">-</span>}
            </span>
          ))}
        </div>
        <div className="e2e-recovery-actions">
          <Button
            type="text"
            icon={copied ? <CheckOutlined /> : <CopyOutlined />}
            onClick={() =>
              navigator.clipboard
                .writeText(recoveryKey)
                .then(() => setCopied(true))
                .catch(() => message.error(t("couldntCopySelectTheKey")))
            }
          >
            {copied ? t("copied") : t("copy")}
          </Button>
          <Button
            type="text"
            icon={<DownloadOutlined />}
            onClick={() =>
              downloadText(
                "2keevo-recovery-key.txt",
                t("recoveryKeyFile", { email, key: recoveryKey })
              )
            }
          >
            {t("downloadTxt")}
          </Button>
        </div>
      </div>

      <div className="e2e-recovery-confirm">
        <Checkbox checked={saved} onChange={(event) => setSaved(event.target.checked)}>
          {t("iSavedMyRecoveryKey")}
        </Checkbox>
        <label className="e2e-field">
          <span>{t("typeTheLast4Characters")}</span>
          <Input
            value={typed}
            maxLength={4}
            placeholder={"••••"}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setTyped(event.target.value)}
            status={wrong ? "error" : undefined}
            suffix={matches ? <CheckCircleFilled style={{ color: "var(--colorSuccess)" }} /> : <span />}
            className="mono e2e-recovery-code"
          />
          {wrong && <div className="e2e-recovery-hint is-error">{t("thatDoesntMatchTheEnd")}</div>}
        </label>
      </div>
    </div>
  );
};

// Changing the master password, or making a new recovery key: both need the
// current master password and the open vault key.
export const MasterPasswordModal = ({
  mode,
  onClose,
  forced = false,
}: {
  mode: "password" | "recovery" | null;
  onClose: () => void;
  /** After a company admin set a temporary one: the person must choose their own now. */
  forced?: boolean;
}) => {
  const { me, setStore } = useAuthStore();
  const keys = useKeyStore((state) => state.keys);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [newRecovery, setNewRecovery] = useState<Awaited<ReturnType<typeof replaceRecovery>> | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    setCurrent("");
    setNext("");
    setRepeat("");
    setError("");
    setNewRecovery(null);
    setConfirmed(false);
  }, [mode]);

  const proveCurrent = async () => {
    const signIn = await masterKeysFor(String(me?.email || ""), current);
    if (!signIn) throw new Error(t("endToEndEncryptionIsnt"));
    return signIn.authKey;
  };

  const submit = async () => {
    if (!keys) return;
    setError("");
    setBusy(true);
    try {
      if (mode === "password") {
        if (next !== repeat) throw new Error(t("theTwoPasswordsDontMatch"));
        const found = await masterPasswordProblems(next);
        if (found.length) throw new Error(t("yourMasterPasswordNeeds", { value: found.join(i18n.t("auth:needJoin")) }));
        const currentAuthKey = await proveCurrent();
        const change = await relockForPassword(next, keys.userKey);
        await fetcherPost("/api/auth/e2e/master-password", { ...change, currentAuthKey });
        message.success(t("masterPasswordChangedOtherDevices"));
        if (me?.mustChangeMasterPassword) setStore({ me: { ...me, mustChangeMasterPassword: false } });
        onClose();
      } else if (!newRecovery) {
        await proveCurrent();
        setNewRecovery(await replaceRecovery(keys.userKey));
      } else {
        await fetcherPost("/api/auth/e2e/recovery-key", {
          authKey: await proveCurrent(),
          recoveryProtectedUserKey: newRecovery.recoveryProtectedUserKey,
          recoveryAuth: newRecovery.recoveryAuth,
        });
        message.success(t("newRecoveryKeySavedThe"));
        onClose();
      }
    } catch (submitError: any) {
      setError(submitError?.message || t("somethingWentWrong"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!mode}
      onCancel={busy || forced ? undefined : onClose}
      closable={!forced}
      zIndex={forced ? 1200 : undefined}
      cancelButtonProps={forced ? { style: { display: "none" } } : undefined}
      title={forced ? t("chooseYourOwnMasterPassword") : mode === "password" ? t("changeMasterPassword") : t("newRecoveryKey")}
      okText={mode === "password" ? t("changeIt") : newRecovery ? t("saveNewRecoveryKey") : t("continue")}
      okButtonProps={{
        loading: busy,
        disabled: !current || (mode === "password" ? !next || !repeat : !!newRecovery && !confirmed),
      }}
      onOk={submit}
      destroyOnHidden
      maskClosable={false}
      width={520}
    >
      <div className="e2e-step">
        {!keys && <Alert type="warning" showIcon message={t("unlockYourVaultFirst")} />}
        {forced && (
          <p className="e2e-note">
            {t("aCompanyAdminResetYour")}
          </p>
        )}
        {!newRecovery && (
          <label className="e2e-field">
            <span>{t("currentMasterPassword")}</span>
            <Input.Password autoFocus value={current} autoComplete="current-password" onChange={(event) => setCurrent(event.target.value)} />
          </label>
        )}
        {mode === "password" && (
          <>
            <label className="e2e-field">
              <span>{t("newMasterPassword")}</span>
              <Input.Password value={next} autoComplete="new-password" onChange={(event) => setNext(event.target.value)} />
            </label>
            <label className="e2e-field">
              <span>{t("typeItAgain")}</span>
              <Input.Password value={repeat} autoComplete="new-password" onChange={(event) => setRepeat(event.target.value)} />
            </label>
            <p className="e2e-note">{t("yourItemsArentReEncrypted")}</p>
          </>
        )}
        {mode === "recovery" && newRecovery && (
          <RecoveryKeyStep recoveryKey={newRecovery.recoveryKey} email={me?.email || ""} onConfirmed={setConfirmed} />
        )}
        {error && <p className="e2e-error">{error}</p>}
      </div>
    </Modal>
  );
};

// End-to-end encryption in Security settings.
const EncryptionSection = () => {
  const { me } = useAuthStore();
  const keys = useKeyStore((state) => state.keys);
  const [mode, setMode] = useState<"password" | "recovery" | null>(null);
  const [print, setPrint] = useState("");
  const publicKey = keys?.publicKey || me?.publicKey;
  useEffect(() => {
    if (publicKey) fingerprint(publicKey).then(setPrint).catch(() => setPrint(""));
  }, [publicKey]);

  return (
    <section className="security-section">
      <h2>{t("endToEndEncryption")}</h2>
      <p className="security-section-note">
        {t("yourItemsAreEncryptedIn")}
      </p>
      <div className="manage-list">
        <div className="manage-row">
          <span className="manage-icon">
            <SafetyOutlined />
          </span>
          <div className="manage-main">
            <strong>
              {t("masterPassword")}{" "}<Tag color="green">{t("on")}</Tag>
            </strong>
            <span>
              {me?.e2eSince ? t("onSince", { date: dayjsExtra(me.e2eSince).format("D MMM YYYY") }) : ""}
              {t("nobodyElseCanResetIt")}
            </span>
          </div>
          <div className="manage-actions">
            <Button onClick={() => setMode("password")}>{t("changeMasterPassword")}</Button>
            <Button onClick={() => setMode("recovery")}>{t("newRecoveryKey")}</Button>
          </div>
        </div>
        {print && (
          <div className="manage-row">
            <span className="manage-icon">
              <LockOutlined />
            </span>
            <div className="manage-main">
              <strong className="mono">{print}</strong>
              <span>
                {t("yourKeyFingerprintWhenSomeone")}
              </span>
            </div>
          </div>
        )}
      </div>
      <MasterPasswordModal mode={mode} onClose={() => setMode(null)} />
    </section>
  );
};

export default EncryptionSection;
