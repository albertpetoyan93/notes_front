import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Button } from "antd";
import { BrandLockup } from "../../components/header/LeftHeader";
import { fetcherPost } from "../../configs/axios";
import useAuth from "../../hooks/useAuth";
import { findOpenVaultKeys } from "../../store/keyStore";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

type Phase = "checking" | "confirm" | "done" | "error";

function waitForExtension() {
  return new Promise<boolean>((resolve) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(false);
    }, 2000);

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (
        !data ||
        data.source !== "keevo-extension" ||
        data.type !== "keevo-connect-result"
      ) {
        return;
      }
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(Boolean(data.ok));
    }

    window.addEventListener("message", onMessage);
  });
}

const KeevoConnectPage = () => {
  const [params] = useSearchParams();
  const nonce = params.get("nonce") || "";
  const { getMe } = useAuth();
  const [phase, setPhase] = useState<Phase>("checking");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!nonce) {
      setPhase("error");
      setError(t("openThisPageFromThe"));
      return;
    }

    let cancelled = false;
    getMe()
      .then((user) => {
        if (cancelled) return;
        setEmail(user?.email || "");
        setPhase("confirm");
      })
      .catch((err: { message?: string; code?: string; response?: { data?: { code?: string } } }) => {
        if (cancelled) return;
        const message = err?.message || "";
        if ((err?.response?.data?.code ?? err?.code) === "unauthorized") return;
        setPhase("error");
        setError(message || t("couldNotCheckYourAccount"));
      });

    return () => {
      cancelled = true;
    };
    // Confirm once for this nonce.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce]);

  async function allow() {
    setBusy(true);
    setError("");
    try {
      const data = await fetcherPost("/api/auth/extension/connect", {});
      // End-to-end accounts: hand over the vault keys this browser already has
      // open, so the extension starts unlocked. None open: it asks to unlock.
      const vaultKeys = data.user?.e2eEnabled ? await findOpenVaultKeys() : null;
      window.postMessage(
        {
          source: "keevo-web",
          type: "keevo-connect",
          nonce,
          accessToken: data.accessToken,
          refreshToken: data.refreshToken,
          email: data.user?.email || email,
          vaultKeys,
        },
        window.location.origin,
      );
      const accepted = await waitForExtension();
      if (!accepted) {
        setPhase("error");
        setError(t("2keevoDidNotAcceptThe"));
        return;
      }
      window.close();
      setPhase("done");
    } catch (err: any) {
      setPhase("error");
      setError(err?.message || t("couldNotSign2keevoIn"));
    } finally {
      setBusy(false);
    }
  }

  function decline() {
    window.postMessage(
      { source: "keevo-web", type: "keevo-connect-cancel", nonce },
      window.location.origin,
    );
    window.close();
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
      }}
    >
      <div style={{ width: "100%", maxWidth: 380, textAlign: "center" }}>
        <BrandLockup large />
        {phase === "checking" && <p>{t("checkingYourAccount")}</p>}
        {phase === "confirm" && (
          <>
            <h1 style={{ fontSize: 20, margin: "20px 0 8px" }}>
              {t("signInTo2keevo")}
            </h1>
            <p style={{ marginBottom: 20 }}>
              {t("keevoWillUse", { account: email || t("yourWebsiteAccount") })}
            </p>
            <Button type="primary" loading={busy} onClick={allow} block>
              {t("continue")}
            </Button>
            <Button type="text" disabled={busy} onClick={decline} block style={{ marginTop: 8 }}>
              {t("decline")}
            </Button>
          </>
        )}
        {phase === "done" && (
          <>
            <h1 style={{ fontSize: 20, margin: "20px 0 8px" }}>
              {t("2keevoIsSignedIn")}
            </h1>
            <p>{t("youCanCloseThisWindow")}</p>
          </>
        )}
        {phase === "error" && (
          <p style={{ marginTop: 20 }}>{error}</p>
        )}
      </div>
    </div>
  );
};

export default KeevoConnectPage;
