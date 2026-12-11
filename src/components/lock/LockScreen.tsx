import { KeyOutlined, LockOutlined } from "@ant-design/icons";
import { Button, Input } from "antd";
import { useState, type FormEvent } from "react";
import { fetcherPost } from "../../configs/axios";
import useAuth from "../../hooks/useAuth";
import { useAuthStore } from "../../store/authStore";
import { afterUnlock } from "../../utils/autoLock";
import { isCancelled, passkeysSupported, unlockWithPasskey } from "../../utils/passkeys";
import { masterKeysFor, openVault } from "../../utils/vaultKeys";
import { BrandLockup } from "../header/LeftHeader";
import "./LockScreen.scss";
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

// Shown instead of the vault while the session is locked. Items were dropped
// from memory on lock and load again after unlocking.
const LockScreen = ({ onUnlocked }: { onUnlocked: () => void }) => {
  const { me } = useAuthStore();
  const { logOut } = useAuth();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<"password" | "passkey" | null>(null);
  const [error, setError] = useState("");
  // End-to-end accounts open their keys here, from the master password.
  // Every account unlocks with its master password (stage 10.6).
  const masterPassword = true;

  const done = () => {
    setPassword("");
    afterUnlock();
    onUnlocked();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!password || busy) return;
    setBusy("password");
    setError("");
    try {
      if (masterPassword) {
        const keys = await masterKeysFor(String(me?.email || ""), password);
        if (!keys) throw new Error(t("couldNotUnlockTryAgain"));
        const result = await fetcherPost("/api/auth/unlock", { authKey: keys.authKey });
        await openVault(keys.masterKey, result.keys);
      } else {
        await fetcherPost("/api/auth/unlock", { password });
      }
      done();
    } catch (unlockError: any) {
      setError(unlockError?.message || t("couldNotUnlockTryAgain"));
      setPassword("");
    } finally {
      setBusy(null);
    }
  };

  const withPasskey = async () => {
    if (busy) return;
    setBusy("passkey");
    setError("");
    try {
      const result = await unlockWithPasskey();
      // End-to-end accounts: only a passkey set up for unlock can open the keys.
      if (masterPassword && !result.vaultOpened) {
        // The server unlocked the session, but the vault didn't open here: lock it again.
        await fetcherPost("/api/auth/lock", {}).catch(() => undefined);
        setError(t("thisPasskeyCantOpenYour"));
        return;
      }
      done();
    } catch (unlockError: any) {
      if (!isCancelled(unlockError)) {
        setError(unlockError?.message || t("couldNotUnlockWithA"));
      }
    } finally {
      setBusy(null);
    }
  };

  const name = me?.fullName || me?.username || "";

  return (
    <div className="lock-screen" role="dialog" aria-modal="true" aria-labelledby="lock-title">
      <div className="lock-card">
        <div className="lock-brand">
          <BrandLockup />
        </div>
        <span className="lock-icon" aria-hidden="true">
          <LockOutlined />
        </span>
        <h1 id="lock-title" className="display-font">
          {t("2keevoIsLocked")}
        </h1>
        <p className="lock-who">
          {name ? `${name} · ` : ""}
          {me?.email}
        </p>

        <form className="lock-form" onSubmit={submit}>
          <label htmlFor="lock-password" className="lock-label">
            {masterPassword ? t("yourMasterPassword") : t("your2keevoPassword")}
          </label>
          <Input.Password
            id="lock-password"
            size="large"
            autoFocus
            autoComplete="current-password"
            value={password}
            status={error ? "error" : undefined}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && (
            <p className="lock-error" role="alert">
              {error}
            </p>
          )}
          <Button
            type="primary"
            size="large"
            htmlType="submit"
            block
            loading={busy === "password"}
            disabled={!password}
          >
            {busy === "password" && masterPassword ? t("openingYourVault") : t("unlock")}
          </Button>
        </form>

        {/* End-to-end accounts: passkeys set up for unlock open the keys (PRF). */}
        {passkeysSupported() && (
          <Button
            size="large"
            block
            icon={<KeyOutlined />}
            loading={busy === "passkey"}
            onClick={withPasskey}
          >
            {t("unlockWithAPasskey")}
          </Button>
        )}

        <p className="lock-note">
          {t("lockedAfterAWhileWithout")}
        </p>
        <Button type="link" onClick={() => logOut()}>
          {t("signOutInstead")}
        </Button>
      </div>
    </div>
  );
};

export default LockScreen;
