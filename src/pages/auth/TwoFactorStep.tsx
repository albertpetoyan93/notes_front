import { Button, Form, Input } from "antd";
import { useState } from "react";
import useAuth from "../../hooks/useAuth";
import { useAuthStore } from "../../store/authStore";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

// Second sign-in step: a 6-digit code from the authenticator app, or a recovery code.
const TwoFactorStep = ({
  challengeToken,
  onBack,
}: {
  challengeToken: string;
  onBack: () => void;
}) => {
  const { verifyTwoFactor } = useAuth();
  const { loading } = useAuthStore();
  const [useRecovery, setUseRecovery] = useState(false);
  const [form] = Form.useForm();

  const submit = async (code: string) => {
    try {
      await verifyTwoFactor(challengeToken, code);
    } catch (err: any) {
      // An expired challenge cannot be retried with another code.
      if ((err?.response?.data?.code ?? err?.code) === "challenge_expired") {
        onBack();
        return;
      }
      form.resetFields();
    }
  };

  return (
    <>
      <h1 className="auth-title">{t("twoFactorAuthentication")}</h1>
      <Form
        form={form}
        layout="vertical"
        requiredMark={false}
        onFinish={(values: { code: string }) => submit(values.code)}
      >
        {useRecovery ? (
          <>
            <p className="auth-note">
              {t("enterOneOfTheRecovery")}
            </p>
            <Form.Item
              name="code"
              label={t("recoveryCode")}
              rules={[{ required: true, message: t("enterARecoveryCode") }]}
            >
              <Input placeholder={t("xxxxxXxxxx")} autoComplete="off" autoFocus />
            </Form.Item>
          </>
        ) : (
          <>
            <p className="auth-note">
              {t("enterThe6DigitCode")}
            </p>
            <Form.Item
              name="code"
              rules={[
                { required: true, message: t("enterTheCode") },
                { len: 6, message: t("theCodeHas6Digits") },
              ]}
            >
              <Input.OTP
                length={6}
                autoFocus
                inputMode="numeric"
                formatter={(value) => value.replace(/\D/g, "")}
                onChange={(value) => {
                  if (/^\d{6}$/.test(value)) submit(value);
                }}
              />
            </Form.Item>
          </>
        )}
        <Button
          className="auth-submit"
          type="primary"
          htmlType="submit"
          loading={loading}
          block
        >
          {t("verify")}
        </Button>
        <p className="auth-switch">
          <a
            href="#"
            onClick={(event) => {
              event.preventDefault();
              form.resetFields();
              setUseRecovery(!useRecovery);
            }}
          >
            {useRecovery ? t("useTheAuthenticatorApp") : t("useARecoveryCode")}
          </a>
          {" · "}
          <a
            href="#"
            onClick={(event) => {
              event.preventDefault();
              onBack();
            }}
          >
            {t("backToSignIn")}
          </a>
        </p>
      </Form>
    </>
  );
};

export default TwoFactorStep;
