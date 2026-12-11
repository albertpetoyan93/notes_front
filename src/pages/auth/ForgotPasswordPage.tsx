import { useState } from "react";
import { Button, Form, Input } from "antd";
import { NavLink } from "react-router-dom";
import useAuth from "../../hooks/useAuth";
import { useAuthStore } from "../../store/authStore";
import { AuthFrame } from "./AuthPanel";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

const ForgotPasswordPage = () => {
  const { requestPasswordReset } = useAuth();
  const { loading } = useAuthStore();
  const [sent, setSent] = useState("");

  const onFinish = async (values: { email: string }) => {
    setSent(await requestPasswordReset(values.email));
  };

  return (
    <AuthFrame>
      <h1 className="auth-title">{t("resetPassword")}</h1>
      {sent ? (
        <>
          <p className="auth-note">{sent}</p>
          <p className="auth-switch">
            <NavLink to="/auth/login">{t("backToSignIn")}</NavLink>
          </p>
        </>
      ) : (
        <Form layout="vertical" onFinish={onFinish} requiredMark={false}>
          <p className="auth-note">
            {t("enterTheEmailOnYour")}
          </p>
          <p className="auth-note">
            {t("yourAccountUsesAMaster")}{" "}
            <NavLink to="/auth/recover">{t("useYourRecoveryKey")}</NavLink>{" "}{t("insteadNothingIsLost2keevo")}
          </p>
          <Form.Item
            name="email"
            label={t("emailAddress")}
            rules={[
              { required: true, message: t("pleaseEnterYourEmail") },
              { type: "email", message: t("pleaseEnterAValidEmail") },
            ]}
          >
            <Input placeholder={t("emailAddress")} />
          </Form.Item>
          <Button
            className="auth-submit"
            type="primary"
            htmlType="submit"
            loading={loading}
            block
          >
            {t("sendResetLink")}
          </Button>
          <p className="auth-switch">
            <NavLink to="/auth/login">{t("backToSignIn")}</NavLink>
          </p>
        </Form>
      )}
    </AuthFrame>
  );
};

export default ForgotPasswordPage;
