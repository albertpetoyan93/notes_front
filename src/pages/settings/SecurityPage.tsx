import {
  CheckOutlined,
  ChromeOutlined,
  CopyOutlined,
  DesktopOutlined,
  LogoutOutlined,
  MobileOutlined,
  SafetyOutlined,
} from "@ant-design/icons";
import {
  Button,
  Checkbox,
  Input,
  Modal,
  QRCode,
  Spin,
  Tag,
  Typography,
  message,
} from "antd";
import { useCallback, useEffect, useState } from "react";
import ActivityList from "../../components/activity/ActivityList";
import { fetcherDelete, fetcherGet, fetcherPost } from "../../configs/axios";
import { useAuthStore } from "../../store/authStore";
import dayjsExtra from "../../utils/dayjs";
import { browserAndOs, isPhoneAgent } from "../../utils/device";
import { passwordProof } from "../../utils/vaultKeys";
import "../company/CompanyPage.scss";
import AutoLockSection from "./AutoLockSection";
import EncryptionSection from "./EncryptionSection";
import LanguageSection from "./LanguageSection";
import ClipboardSection from "./ClipboardSection";
import BreachEmailSection from "./BreachEmailSection";
import PasskeysSection from "./PasskeysSection";
import "./SecurityPage.scss";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "settings");

interface TwoFactorStatus {
  enabled: boolean;
  recoveryCodesLeft: number;
}

interface SessionRow {
  id: number;
  kind: "web" | "extension";
  userAgent?: string | null;
  ip?: string | null;
  lastUsedAt: string;
  createdAt: string;
  current: boolean;
}

const deviceLabel = (session: SessionRow) => {
  const name = browserAndOs(session.userAgent) || t("browser");
  return session.kind === "extension" ? t("browserExtension2", { name }) : name;
};

const deviceIcon = (session: SessionRow) => {
  if (session.kind === "extension") return <ChromeOutlined />;
  if (isPhoneAgent(session.userAgent)) return <MobileOutlined />;
  return <DesktopOutlined />;
};

const errorText = (err: any, fallback: string) => err?.message || fallback;

const RecoveryCodes = ({ codes }: { codes: string[] }) => {
  const text = codes.join("\n");
  const download = () => {
    const url = URL.createObjectURL(new Blob([t("recoveryCodesFile", { codes: text })], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "2keevo-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="recovery-codes">
      <p>
        {t("eachCodeSignsYouIn")}
      </p>
      <ul>
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="recovery-codes-actions">
        <Typography.Text copyable={{ text, tooltips: [t("copyAll"), t("copied")] }}>{t("copy")}</Typography.Text>
        <Button size="small" onClick={download}>
          {t("downloadTxt")}
        </Button>
      </div>
    </div>
  );
};

// Turn on: scan the QR code, confirm one code, then save the recovery codes.
const EnableModal = ({ open, onClose }: { open: boolean; onClose: (changed: boolean) => void }) => {
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [secretCopied, setSecretCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSetup(null);
    setSecretCopied(false);
    setCode("");
    setCodes(null);
    setSaved(false);
    fetcherPost("/api/auth/2fa/setup", {})
      .then(setSetup)
      .catch((err) => {
        message.error(errorText(err, t("couldNotStartTheSetup")));
        onClose(false);
      });
    // onClose is recreated by the parent on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const enable = async (value = code) => {
    if (!/^\d{6}$/.test(value)) return;
    setBusy(true);
    try {
      const data = await fetcherPost("/api/auth/2fa/enable", { code: value });
      setCodes(data.recoveryCodes);
    } catch (err) {
      message.error(errorText(err, t("thatCodeIsNotValid")));
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  if (codes) {
    return (
      <Modal
        open={open}
        title={t("saveYourRecoveryCodes")}
        closable={false}
        maskClosable={false}
        footer={
          <Button type="primary" disabled={!saved} onClick={() => onClose(true)}>
            {t("done")}
          </Button>
        }
      >
        <RecoveryCodes codes={codes} />
        <Checkbox checked={saved} onChange={(event) => setSaved(event.target.checked)}>
          {t("iSavedMyRecoveryCodes")}
        </Checkbox>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      title={t("turnOnTwoFactorAuthentication")}
      onCancel={() => onClose(false)}
      okText={t("turnOn")}
      okButtonProps={{ disabled: code.length !== 6, loading: busy }}
      onOk={() => enable()}
    >
      {!setup ? (
        <div className="security-loading">
          <Spin />
        </div>
      ) : (
        <div className="enable-2fa">
          <section className="enable-2fa-step">
            <span className="enable-2fa-num">1</span>
            <div className="enable-2fa-body">
              <p>
                {t("scanThisQrCodeWith")}
              </p>
              <div className="enable-2fa-qr">
                <QRCode value={setup.otpauthUrl} size={168} bordered={false} />
              </div>
              <div className="enable-2fa-secret">
                <span className="enable-2fa-secret-label">{t("cantScanItEnterThis")}</span>
                <div className="enable-2fa-secret-row">
                  <code className="mono">{setup.secret.match(/.{1,4}/g)?.join(" ")}</code>
                  <Button
                    type="text"
                    size="small"
                    aria-label={t("copyKey")}
                    icon={secretCopied ? <CheckOutlined /> : <CopyOutlined />}
                    onClick={() =>
                      navigator.clipboard
                        .writeText(setup.secret)
                        .then(() => {
                          setSecretCopied(true);
                          setTimeout(() => setSecretCopied(false), 2000);
                        })
                        .catch(() => message.error(t("couldntCopySelectTheKey")))
                    }
                  >
                    {secretCopied ? t("copied") : t("copy")}
                  </Button>
                </div>
              </div>
            </div>
          </section>
          <section className="enable-2fa-step">
            <span className="enable-2fa-num">2</span>
            <div className="enable-2fa-body">
              <p>{t("enterThe6DigitCode")}</p>
              <Input.OTP
                className="enable-2fa-otp"
                length={6}
                value={code}
                inputMode="numeric"
                autoFocus
                formatter={(value) => value.replace(/\D/g, "")}
                onChange={(value) => {
                  setCode(value);
                  if (/^\d{6}$/.test(value)) enable(value);
                }}
              />
            </div>
          </section>
        </div>
      )}
    </Modal>
  );
};

// Turn off or get new recovery codes: both ask for a current code.
const CodeModal = ({
  mode,
  onClose,
}: {
  mode: "disable" | "regenerate" | null;
  onClose: (changed: boolean) => void;
}) => {
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setPassword("");
    setCode("");
    setCodes(null);
  }, [mode]);

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === "disable") {
        await fetcherPost("/api/auth/2fa/disable", { password: await passwordProof(password), code });
        message.success(t("twoFactorAuthenticationIsOff"));
        onClose(true);
      } else {
        const data = await fetcherPost("/api/auth/2fa/recovery-codes", { code });
        setCodes(data.recoveryCodes);
      }
    } catch (err) {
      message.error(errorText(err, t("thatCodeIsNotValid")));
    } finally {
      setBusy(false);
    }
  };

  if (codes) {
    return (
      <Modal
        open
        title={t("newRecoveryCodes")}
        closable={false}
        maskClosable={false}
        footer={
          <Button type="primary" onClick={() => onClose(true)}>
            {t("done")}
          </Button>
        }
      >
        <p>{t("yourOldRecoveryCodesNo")}</p>
        <RecoveryCodes codes={codes} />
      </Modal>
    );
  }

  return (
    <Modal
      open={!!mode}
      title={mode === "disable" ? t("turnOffTwoFactorAuthentication") : t("getNewRecoveryCodes")}
      onCancel={() => onClose(false)}
      okText={mode === "disable" ? t("turnOff") : t("getNewCodes")}
      okButtonProps={{
        danger: mode === "disable",
        loading: busy,
        disabled: !code.trim() || (mode === "disable" && !password),
      }}
      onOk={submit}
    >
      <div className="code-modal">
        {mode === "disable" && (
          <>
            <p>{t("yourAccountWillBeProtected")}</p>
            <label htmlFor="disable-2fa-password">{t("password")}</label>
            <Input.Password
              id="disable-2fa-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
            />
          </>
        )}
        <label htmlFor="code-modal-code">{t("codeFromYourAuthenticatorApp")}</label>
        <Input
          id="code-modal-code"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="123456"
          autoComplete="off"
          onPressEnter={() => code.trim() && submit()}
        />
      </div>
    </Modal>
  );
};

const SecurityPage = () => {
  const { me, setStore } = useAuthStore();
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [sessions, setSessions] = useState<SessionRow[] | null>(null);
  const [enableOpen, setEnableOpen] = useState(false);
  const [codeMode, setCodeMode] = useState<"disable" | "regenerate" | null>(null);

  const load = useCallback(async () => {
    try {
      const [nextStatus, nextSessions] = await Promise.all([
        fetcherGet("/api/auth/2fa/status"),
        fetcherGet("/api/auth/sessions"),
      ]);
      setStatus(nextStatus);
      setSessions(
        [...nextSessions].sort((a: SessionRow, b: SessionRow) => Number(b.current) - Number(a.current))
      );
      if (me && me.twoFactorEnabled !== nextStatus.enabled) {
        setStore({ me: { ...me, twoFactorEnabled: nextStatus.enabled } });
      }
    } catch (err) {
      message.error(errorText(err, t("couldNotLoadSecuritySettings")));
    }
  }, [me, setStore]);

  useEffect(() => {
    load();
    // Load once; load() itself refreshes the store.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const revoke = (session: SessionRow) => {
    Modal.confirm({
      title: t("signOut", { value: deviceLabel(session) }),
      okText: t("signOut2"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await fetcherDelete(`/api/auth/sessions/${session.id}`);
          setSessions((rows) => rows?.filter((row) => row.id !== session.id) || null);
        } catch (err) {
          message.error(errorText(err, t("couldNotSignOutThat")));
        }
      },
    });
  };

  const revokeOthers = () => {
    Modal.confirm({
      title: t("signOutAllOtherDevices"),
      content: t("everyBrowserAndExtensionExcept"),
      okText: t("signOutOthers"),
      okButtonProps: { danger: true },
      onOk: async () => {
        try {
          await fetcherPost("/api/auth/sessions/revoke-others", {});
          setSessions((rows) => rows?.filter((row) => row.current) || null);
        } catch (err) {
          message.error(errorText(err, t("couldNotSignOutOther")));
        }
      },
    });
  };

  const others = (sessions || []).filter((session) => !session.current).length;

  return (
    <div className="manage-page security-page">
      <div className="manage-head">
        <div>
          <h1>{t("security")}</h1>
          <p>{t("passkeysASecondSignIn")}</p>
        </div>
      </div>

      <section className="security-section">
        <h2>{t("twoFactorAuthentication")}</h2>
        {!status ? (
          <div className="security-loading">
            <Spin />
          </div>
        ) : (
          <div className="manage-list">
            <div className="manage-row">
              <span className="manage-icon">
                <SafetyOutlined />
              </span>
              <div className="manage-main">
                <strong>
                  {t("authenticatorApp")}{" "}
                  {status.enabled ? <Tag color="green">{t("on2")}</Tag> : <Tag>{t("off2")}</Tag>}
                </strong>
                <span>
                  {status.enabled
                    ? t("codesLeft", { count: status.recoveryCodesLeft })
                    : t("afterYourPasswordAlsoAsk")}
                </span>
              </div>
              <div className="manage-actions">
                {status.enabled ? (
                  <>
                    <Button onClick={() => setCodeMode("regenerate")}>{t("newRecoveryCodes")}</Button>
                    <Button danger onClick={() => setCodeMode("disable")}>
                      {t("turnOff")}
                    </Button>
                  </>
                ) : (
                  <Button type="primary" onClick={() => setEnableOpen(true)}>
                    {t("turnOn")}
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <PasskeysSection />

      <EncryptionSection />

      <LanguageSection />

      <AutoLockSection />

      <ClipboardSection />

      <BreachEmailSection />

      <section className="security-section">
        <div className="security-section-head">
          <h2>{t("whereYoureSignedIn")}</h2>
          {others > 0 && (
            <Button icon={<LogoutOutlined />} onClick={revokeOthers}>
              {t("signOutOtherDevices")}
            </Button>
          )}
        </div>
        {!sessions ? (
          <div className="security-loading">
            <Spin />
          </div>
        ) : (
          <ul className="manage-list">
            {sessions.map((session) => (
              <li key={session.id} className="manage-row">
                <span className="manage-icon">{deviceIcon(session)}</span>
                <div className="manage-main">
                  <strong>
                    {deviceLabel(session)}{" "}
                    {session.current && <Tag color="purple">{t("thisDevice")}</Tag>}
                  </strong>
                  <span>
                    {session.current
                      ? t("activeNow")
                      : t("lastActive", { value: dayjsExtra(session.lastUsedAt).fromNow() })}
                    {session.ip ? ` · ${session.ip}` : ""}
                    {t("signedInOn", { date: dayjsExtra(session.createdAt).format("ll") })}
                  </span>
                </div>
                <div className="manage-actions">
                  {!session.current && (
                    <Button size="small" onClick={() => revoke(session)}>
                      {t("signOut2")}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="security-section">
        <h2>{t("recentAccountActivity")}</h2>
        <p className="security-section-note">
          {t("signInsWrongPasswordsOr")}
        </p>
        <div className="manage-card">
          <ActivityList url="/api/auth/activity" emptyText={t("noActivityYet")} />
        </div>
      </section>

      <EnableModal
        open={enableOpen}
        onClose={(changed) => {
          setEnableOpen(false);
          if (changed) {
            message.success(t("twoFactorAuthenticationIsOn"));
            load();
          }
        }}
      />
      <CodeModal
        mode={codeMode}
        onClose={(changed) => {
          setCodeMode(null);
          if (changed) load();
        }}
      />
    </div>
  );
};

export default SecurityPage;
