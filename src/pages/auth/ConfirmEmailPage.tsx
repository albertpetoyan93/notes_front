import { Spin } from "antd";
import { useEffect, useRef, useState } from "react";
import { NavLink, useSearchParams } from "react-router-dom";
import { fetcherPost } from "../../configs/axios";
import { confirmedSignedInAccount } from "../../components/shell/confirmEmailRule";
import { useAuthStore } from "../../store/authStore";
import { AuthFrame } from "./AuthPanel";
import { Trans } from "react-i18next";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

// The link from the confirmation email (F15): /auth/confirm-email?token=...
const ConfirmEmailPage = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [state, setState] = useState<{ email?: string; error?: string } | null>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return; // single-use link: don't post twice (StrictMode)
    sent.current = true;
    if (!token) {
      setState({ error: t("thisLinkIsntCompleteOpen") });
      return;
    }
    fetcherPost("/api/auth/email/confirm", { token })
      .then((result: { email: string }) => {
        setState({ email: result.email });
        const me = useAuthStore.getState().me;
        if (confirmedSignedInAccount(me, result.email)) useAuthStore.getState().setStore({ me: { ...me, emailVerified: true } });
      })
      .catch((error: any) =>
        setState({ error: `${error?.message || t("thisLinkIsInvalidOr")} ${t("signInToSendANewOne")}` })
      );
  }, [token]);

  // Outside PublicLayout (which sends signed-in people to the vault), so it brings its own frame.
  return (
    <div className="auth-layout">
    <AuthFrame languageSwitch={false}>
      <h1 className="auth-title">{t("confirmYourEmail")}</h1>
      {!state && <Spin />}
      {state?.email && (
        <p className="auth-note">
          <Trans t={t} i18nKey="isConfirmedInvitesAndItems" values={{ email: state.email }} components={{ strong: <strong /> }} />
        </p>
      )}
      {state?.error && <p className="auth-note">{state.error}</p>}
      {state && (
        <p className="auth-switch">
          <NavLink to="/">{t("openYourVault")}</NavLink>
        </p>
      )}
    </AuthFrame>
    </div>
  );
};

export default ConfirmEmailPage;
