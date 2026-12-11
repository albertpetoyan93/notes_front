import { Button } from "antd";
import { useState } from "react";
import { NavLink, useSearchParams } from "react-router-dom";
import { fetcherPost } from "../../configs/axios";
import { forgetLocalSession } from "../../hooks/useAuth";
import { AuthFrame } from "./AuthPanel";
import { isLinkGone } from "./supportLink";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

const linkGone = () => t("linkGone");

type Phase = "ready" | "done" | "gone";

// The emailed link from 2keevo support. Nothing happens until the button is
// pressed: mail scanners open links on their own.
const ConfirmSupportRequestPage = () => {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [phase, setPhase] = useState<Phase>(token ? "ready" : "gone");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      await fetcherPost("/api/auth/support-requests/confirm", { token });
      // Every session was signed out, this one included: drop the open vault keys too.
      forgetLocalSession();
      setPhase("done");
    } catch (e: any) {
      setError(e?.message || t("somethingWentWrongTryAgain"));
      if (isLinkGone(e)) setPhase("gone");
    } finally {
      setBusy(false);
    }
  };

  let body;
  if (phase === "done") {
    body = (
      <>
        <p className="auth-note">
          {t("twoStepSignInIs")}
        </p>
        <p className="auth-switch">
          <NavLink to="/auth/login">{t("signIn2")}</NavLink>
        </p>
      </>
    );
  } else if (phase === "gone") {
    body = (
      <p className="auth-note" role="alert">
        {error || linkGone()}
      </p>
    );
  } else {
    body = (
      <>
        <p className="auth-note">
          {t("2keevoSupportAskedToTurn")}
        </p>
        <p className="auth-note">
          {t("ifYouDidntAsk2keevo")}
        </p>
        {error && (
          <p className="auth-note" role="alert">
            {error}
          </p>
        )}
        <Button className="auth-submit" type="primary" loading={busy} onClick={confirm} block>
          {t("turnOffTwoStepSign")}
        </Button>
      </>
    );
  }

  return (
    <div className="auth-layout">
      <AuthFrame languageSwitch={false}>
        <h1 className="auth-title">{t("turnOffTwoStepSign")}</h1>
        {body}
      </AuthFrame>
    </div>
  );
};

export default ConfirmSupportRequestPage;
