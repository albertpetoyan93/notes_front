import { Button, Form, Input, message } from "antd";
import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { fetcherPost } from "../../configs/axios";
import { openWithRecovery, recoveryProof, relockForPassword } from "../../crypto/account";
import { masterPasswordProblems } from "../../utils/masterPassword";
import { AuthFrame } from "./AuthPanel";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

interface Values {
  email: string;
  recoveryKey: string;
  password: string;
  confirmPassword: string;
}

// Forgot the master password: the recovery key opens the vault key here, in
// the browser, and a new master password locks it again. Nothing is lost.
const RecoverPage = () => {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const onFinish = async (values: Values) => {
    setBusy(true);
    setError("");
    try {
      const problems = await masterPasswordProblems(values.password);
      if (problems.length) throw new Error(t("yourNewMasterPasswordNeeds", { value: problems.join(t("needJoin")) }));
      let proof: string;
      try {
        proof = await recoveryProof(values.recoveryKey);
      } catch {
        throw new Error(t("thatRecoveryKeyIsntComplete"));
      }
      const { recoveryProtectedUserKey } = await fetcherPost("/api/auth/e2e/recover", {
        email: values.email,
        recoveryAuth: proof,
      });
      const userKey = await openWithRecovery(values.recoveryKey, recoveryProtectedUserKey);
      const relocked = await relockForPassword(values.password, userKey);
      await fetcherPost("/api/auth/e2e/recover/complete", {
        email: values.email,
        recoveryAuth: proof,
        ...relocked,
      });
      message.success(t("yourMasterPasswordWasReset"));
      navigate("/auth/login");
    } catch (recoverError: any) {
      setError(recoverError?.message || t("couldNotUseThatRecovery"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthFrame>
      <h1 className="auth-title">{t("useYourRecoveryKey2")}</h1>
      <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
        <p className="auth-note">
          {t("forgotYourMasterPasswordYour")}
        </p>
        <Form.Item
          name="email"
          label={t("emailAddress")}
          rules={[
            { required: true, message: t("pleaseEnterYourEmail") },
            { type: "email", message: t("pleaseEnterAValidEmail") },
          ]}
        >
          <Input placeholder={t("emailAddress")} autoComplete="username" />
        </Form.Item>
        <Form.Item
          name="recoveryKey"
          label={t("recoveryKey")}
          rules={[{ required: true, message: t("pleaseEnterYourRecoveryKey") }]}
        >
          <Input className="mono" placeholder={t("xxxxXxxxXxxxXxxxXxxx")} autoComplete="off" spellCheck={false} />
        </Form.Item>
        <Form.Item
          name="password"
          label={t("newMasterPassword")}
          rules={[{ required: true, message: t("pleaseChooseAMasterPassword") }]}
        >
          <Input.Password placeholder={t("atLeast12Characters")} autoComplete="new-password" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label={t("typeItAgain")}
          dependencies={["password"]}
          rules={[
            { required: true, message: t("pleaseTypeItAgain") },
            ({ getFieldValue }) => ({
              validator(_, value) {
                return !value || getFieldValue("password") === value
                  ? Promise.resolve()
                  : Promise.reject(new Error(t("passwordsDoNotMatch")));
              },
            }),
          ]}
        >
          <Input.Password placeholder={t("typeItAgain")} autoComplete="new-password" />
        </Form.Item>
        {error && (
          <p className="auth-note" role="alert" style={{ color: "var(--colorError)" }}>
            {error}
          </p>
        )}
        <Button className="auth-submit" type="primary" htmlType="submit" loading={busy} block>
          {t("resetMasterPassword")}
        </Button>
        <p className="auth-switch">
          <NavLink to="/auth/forgot">{t("iDontHaveMyRecovery")}</NavLink> · <NavLink to="/auth/login">{t("backToSignIn")}</NavLink>
        </p>
      </Form>
    </AuthFrame>
  );
};

export default RecoverPage;
