import { KeyOutlined, MoonOutlined, SunOutlined } from "@ant-design/icons";
import { Alert, Button, Form, Input } from "antd";
import { useEffect, useState, type ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { BrandLockup } from "../../components/header/LeftHeader";
import LanguageSwitch from "../../components/LanguageSwitch";
import { useTheme } from "../../contexts/ThemeContext";
import useAuth from "../../hooks/useAuth";
import { useAuthStore } from "../../store/authStore";
import {
  cancelPasskeyRequest,
  passkeyAutofillSupported,
  passkeysSupported,
} from "../../utils/passkeys";
import { loginNotice } from "../../utils/signOut";
import TwoFactorStep from "./TwoFactorStep";
import "./AuthPanel.scss";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

type AuthMode = "login" | "register";

/** `languageSwitch` is off where a switch would lose something shown only once: it redraws the page. */
export const AuthFrame = ({ children, languageSwitch = true }: { children: ReactNode; languageSwitch?: boolean }) => {
  const { mode: themeMode, handleThemeChange } = useTheme();
  const nextMode = themeMode === "light" ? "dark" : "light";

  return (
    <div className="auth-panel">
      <button
        type="button"
        className="auth-theme"
        aria-label={
          nextMode === "dark" ? t("switchToDarkMode") : t("switchToLightMode")
        }
        onClick={() => handleThemeChange(nextMode)}
      >
        {themeMode === "light" ? <MoonOutlined /> : <SunOutlined />}
      </button>
      {languageSwitch && <LanguageSwitch className="auth-language" />}
      <BrandLockup large />
      <div className="auth-card">{children}</div>
    </div>
  );
};

const AuthPanel = ({ mode }: { mode: AuthMode }) => {
  const { login, loginWithPasskey, register } = useAuth();
  const { loading } = useAuthStore();
  const location = useLocation();
  const [form] = Form.useForm();
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const passkeyLogin = mode === "login" && !challengeToken;
  // Why the sign-in page is showing (signed out after 12 hours away, F18).
  const notice = mode === "login" ? loginNotice(new URLSearchParams(location.search).get("ended")) : null;

  // Offer saved passkeys in the email field's suggestions, where the browser can.
  const listenForAutofill = () =>
    passkeyAutofillSupported().then((supported) => {
      if (supported) loginWithPasskey(true);
    });

  useEffect(() => {
    if (!passkeyLogin) return;
    listenForAutofill();
    return () => cancelPasskeyRequest();
    // Start once per visit to the sign-in form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passkeyLogin]);

  // The button replaces the waiting autofill request; restart it if this one is cancelled.
  const onPasskey = async () => {
    setPasskeyBusy(true);
    const signedIn = await loginWithPasskey(false);
    setPasskeyBusy(false);
    if (!signedIn) listenForAutofill();
  };

  const onLogin = async (values: { email: string; password: string }) => {
    try {
      const challenge = await login(values);
      if (challenge) setChallengeToken(challenge.challengeToken);
    } catch {
      // useAuth already shows the error.
    }
  };

  const onRegister = (values: { email: string; password: string }) => {
    register({ email: values.email, password: values.password });
  };

  if (mode === "login" && challengeToken) {
    return (
      <AuthFrame>
        <TwoFactorStep
          challengeToken={challengeToken}
          onBack={() => setChallengeToken(null)}
        />
      </AuthFrame>
    );
  }

  return (
    <AuthFrame>
        <div className="auth-tabs">
          <NavLink
            to={{ pathname: "/auth/login", search: location.search }}
            end
          >
            {t("signIn")}
          </NavLink>
          <NavLink to={{ pathname: "/auth/register", search: location.search }}>
            {t("createAccount")}
          </NavLink>
        </div>

        {notice && <Alert className="auth-notice" type="info" showIcon message={notice} />}

        {mode === "login" ? (
          <Form
            form={form}
            layout="vertical"
            onFinish={onLogin}
            autoComplete="off"
            requiredMark={false}
          >
            <Form.Item
              name="email"
              label={t("emailAddress")}
              normalize={(value: string) => value?.trim()}
              rules={[
                { required: true, message: t("pleaseEnterYourEmail") },
                { type: "email", message: t("pleaseEnterAValidEmail") },
              ]}
            >
              {/* Phones would capitalise the first letter or add a space. */}
              <Input
                placeholder={t("emailAddress")}
                autoComplete="username webauthn"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                inputMode="email"
              />
            </Form.Item>
            <div className="auth-password-wrap">
              <NavLink
                className="forgot-link"
                to={{ pathname: "/auth/forgot", search: location.search }}
              >
                {t("forgot")}
              </NavLink>
              <Form.Item
                name="password"
                label={t("password")}
                rules={[
                  { required: true, message: t("pleaseEnterYourPassword") },
                ]}
              >
                <Input.Password placeholder={t("password")} />
              </Form.Item>
            </div>
            <Button
              className="auth-submit"
              type="primary"
              htmlType="submit"
              loading={loading}
              block
            >
              {t("signIn")}
            </Button>
            {passkeysSupported() && (
              <>
                <div className="auth-or" aria-hidden="true">
                  <span>{t("or")}</span>
                </div>
                <Button
                  className="auth-passkey"
                  icon={<KeyOutlined />}
                  loading={passkeyBusy}
                  onClick={onPasskey}
                  block
                >
                  {t("signInWithAPasskey")}
                </Button>
              </>
            )}
            <p className="auth-switch">
              {t("dontHaveAnAccount")}{" "}
              <NavLink
                to={{ pathname: "/auth/register", search: location.search }}
              >
                {t("registerHere")}
              </NavLink>
            </p>
          </Form>
        ) : (
          <Form
            form={form}
            layout="vertical"
            onFinish={onRegister}
            autoComplete="off"
            requiredMark={false}
          >
            {/* Short sign-up: the server makes the username from the email (Dec 2026). */}
            <Form.Item
              name="email"
              label={t("email")}
              normalize={(value: string) => value?.trim()}
              rules={[
                { required: true, message: t("pleaseEnterYourEmail") },
                { type: "email", message: t("pleaseEnterAValidEmail") },
              ]}
            >
              <Input
                placeholder={t("emailAddress")}
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                inputMode="email"
              />
            </Form.Item>
            <Form.Item
              name="password"
              label={t("masterPassword")}
              extra={t("itEncryptsYourVaultOn")}
              rules={[
                { required: true, message: t("pleaseChooseAMasterPassword") },
                { min: 12, message: t("useAtLeast12Characters") },
              ]}
            >
              <Input.Password placeholder={t("atLeast12Characters")} />
            </Form.Item>
            <Form.Item
              name="confirmPassword"
              label={t("confirmPassword")}
              dependencies={["password"]}
              rules={[
                { required: true, message: t("pleaseConfirmYourPassword") },
                ({ getFieldValue }) => ({
                  validator(_, value) {
                    if (!value || getFieldValue("password") === value) {
                      return Promise.resolve();
                    }
                    return Promise.reject(new Error(t("passwordsDoNotMatch")));
                  },
                }),
              ]}
            >
              <Input.Password placeholder={t("confirmPassword")} />
            </Form.Item>
            <Button
              className="auth-submit"
              type="primary"
              htmlType="submit"
              loading={loading}
              block
            >
              {t("createAccount")}
            </Button>
            <p className="auth-switch">
              {t("alreadyHaveAnAccount")}{" "}
              <NavLink
                to={{ pathname: "/auth/login", search: location.search }}
              >
                {t("signInHere")}
              </NavLink>
            </p>
          </Form>
        )}
    </AuthFrame>
  );
};

export default AuthPanel;
