import {
  CheckOutlined,
  CopyOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  LockOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { Button, Input, Spin, Tooltip } from "antd";
import { useEffect, useState, type FormEvent } from "react";
import { useParams } from "react-router-dom";
import { BrandLockup } from "../../components/header/LeftHeader";
import { fetcherGet, fetcherPost } from "../../configs/axios";
import dayjsExtra from "../../utils/dayjs";
import { isSecretField } from "../../utils/secretField";
import { passphraseMatches, proofFor, unsealSecret, type SecretPayload } from "../../utils/secretLink";
import "./SecretLinkPage.scss";
import { openErrorState } from "./openErrorState";
import i18n from "../../i18n";
import { fieldLabel } from "../../i18n/fieldLabel";
import LanguageSwitch from "../../components/LanguageSwitch";

const t = i18n.getFixedT(null, "secrets");

interface Meta {
  expiresAt: string;
  viewsLeft: number;
  // `check`: links made before passphrase proofs.
  passphrase: { salt: string; check?: string } | null;
}

type Phase = "loading" | "ready" | "opening" | "open" | "gone" | "broken";

// The public page for a one-time link. Nothing is used up until "Reveal".
const SecretLinkPage = () => {
  const { id = "" } = useParams();
  const fragment = window.location.hash.slice(1);
  const [phase, setPhase] = useState<Phase>(fragment ? "loading" : "broken");
  const [meta, setMeta] = useState<Meta | null>(null);
  const [passphrase, setPassphrase] = useState("");
  const [error, setError] = useState("");
  const [secret, setSecret] = useState<SecretPayload | null>(null);
  const [viewsLeft, setViewsLeft] = useState(0);
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    document.title = "A secret for you · 2keevo";
    if (!fragment) return;
    fetcherGet(`/api/secrets/${encodeURIComponent(id)}/meta`)
      .then((data: Meta) => {
        setMeta(data);
        setPhase("ready");
      })
      .catch(() => setPhase("gone"));
  }, [id, fragment]);

  const reveal = async (event: FormEvent) => {
    event.preventDefault();
    if (!meta || phase === "opening") return;
    setError("");
    setPhase("opening");
    try {
      // Older links: a wrong passphrase is caught here, before a view is used.
      if (
        meta.passphrase?.check &&
        !(await passphraseMatches(fragment, passphrase, meta.passphrase.salt, meta.passphrase.check))
      ) {
        setError(t("thatPassphraseIsntRightThe"));
        setPhase("ready");
        return;
      }
      // Newer links: the server checks a proof of it, and counts wrong ones.
      const proof =
        meta.passphrase && !meta.passphrase.check
          ? await proofFor(fragment, passphrase, meta.passphrase.salt)
          : undefined;
      let sealed;
      try {
        sealed = await fetcherPost(`/api/secrets/${encodeURIComponent(id)}/open`, proof ? { proof } : {});
      } catch (openError: any) {
        if (openErrorState(openError) === "wrong_passphrase") {
          setError(t("wrongPassphrase", { count: (openError as { triesLeft?: number }).triesLeft ?? 1 }));
          setPhase("ready");
          return;
        }
        throw openError;
      }
      const payload = await unsealSecret(
        sealed,
        fragment,
        meta.passphrase ? passphrase : undefined,
        meta.passphrase?.salt
      );
      // Drop the key from the address bar, so it isn't left in the history.
      window.history.replaceState(null, "", window.location.pathname);
      setSecret(payload);
      setViewsLeft(sealed.viewsLeft);
      setPhase("open");
    } catch (openError: any) {
      const state = openErrorState(openError);
      if (state === "gone" || state === "destroyed") {
        setError(state === "destroyed" ? t("destroyed") : "");
        setPhase("gone");
      } else {
        setError(t("thisLinkIsDamagedAnd"));
        setPhase("ready");
      }
    }
  };

  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied((current) => (current === key ? null : current)), 2000);
    } catch {
      /* The text is on screen to copy by hand. */
    }
  };

  const toggle = (index: number) =>
    setShown((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });

  let body;
  if (phase === "loading") {
    body = <Spin />;
  } else if (phase === "broken" || phase === "gone") {
    body = (
      <>
        <span className="secret-icon is-gone" aria-hidden="true">
          <WarningOutlined />
        </span>
        <h1 className="display-font">{t("thisLinkNoLongerWorks")}</h1>
        <p className="secret-text">
          {phase === "broken"
            ? t("theLinkIsIncompleteAsk")
            : error ||
              t("itWasAlreadyOpenedIt")}
        </p>
      </>
    );
  } else if (phase === "open" && secret) {
    body = (
      <>
        <span className="secret-icon" aria-hidden="true">
          <LockOutlined />
        </span>
        <h1 className="display-font">{secret.title || t("yourSecret")}</h1>
        {secret.fields.length > 0 && (
          <dl className="secret-fields">
            {secret.fields.map((field, index) => {
              const sensitive = isSecretField(field.label);
              const hidden = sensitive && !shown.has(index);
              const key = `field-${index}`;
              return (
                <div key={key}>
                  <dt>{fieldLabel(field.label)}</dt>
                  <dd className={sensitive ? "mono" : undefined}>
                    <span className="secret-value">{hidden ? "••••••••••" : field.value}</span>
                    {sensitive && (
                      <Tooltip title={hidden ? t("show") : t("hide")}>
                        <Button
                          type="text"
                          size="small"
                          aria-label={hidden ? t("show2", { label: fieldLabel(field.label) }) : t("hide2", { label: fieldLabel(field.label) })}
                          icon={hidden ? <EyeOutlined /> : <EyeInvisibleOutlined />}
                          onClick={() => toggle(index)}
                        />
                      </Tooltip>
                    )}
                    <Tooltip title={copied === key ? t("copied") : t("copy", { label: fieldLabel(field.label) })}>
                      <Button
                        type="text"
                        size="small"
                        aria-label={t("copy", { label: fieldLabel(field.label) })}
                        icon={copied === key ? <CheckOutlined /> : <CopyOutlined />}
                        onClick={() => copy(field.value, key)}
                      />
                    </Tooltip>
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        {secret.text && (
          <div className="secret-note">
            <pre>{secret.text}</pre>
            <Button size="small" icon={copied === "text" ? <CheckOutlined /> : <CopyOutlined />} onClick={() => copy(secret.text!, "text")}>
              {copied === "text" ? t("copied") : t("copyText")}
            </Button>
          </div>
        )}
        <p className="secret-warning">
          {viewsLeft > 0
            ? t("moreViews", { count: viewsLeft })
            : t("thisLinkIsNowUsed")}
        </p>
      </>
    );
  } else if (meta) {
    body = (
      <>
        <span className="secret-icon" aria-hidden="true">
          <LockOutlined />
        </span>
        <h1 className="display-font">{t("someoneSentYouASecret")}</h1>
        <p className="secret-text">
          {t("itWasSharedWith2keevo")}
          {meta.viewsLeft === 1
            ? t("itCanBeOpenedOnce")
            : t("itCanBeOpenedMore", { viewsLeft: meta.viewsLeft })}{" "}{t("itExpires", { value: dayjsExtra(meta.expiresAt).fromNow() })}
        </p>
        <form className="secret-form" onSubmit={reveal}>
          {meta.passphrase && (
            <>
              <label htmlFor="secret-passphrase">{t("passphrase")}</label>
              <Input.Password
                id="secret-passphrase"
                size="large"
                autoFocus
                value={passphrase}
                status={error ? "error" : undefined}
                onChange={(event) => setPassphrase(event.target.value)}
              />
              <span className="secret-hint">{t("theSenderGaveYouThis")}</span>
            </>
          )}
          {error && (
            <p className="secret-error" role="alert">
              {error}
            </p>
          )}
          <Button
            type="primary"
            size="large"
            htmlType="submit"
            block
            loading={phase === "opening"}
            disabled={!!meta.passphrase && !passphrase}
          >
            {t("revealTheSecret")}
          </Button>
        </form>
        <p className="secret-hint">
          {meta.viewsLeft === 1
            ? t("afterYouRevealItThe")
            : t("revealingItUsesOneOf")}
        </p>
      </>
    );
  }

  return (
    <div className="secret-page">
      <main className="secret-card" aria-live="polite">
        <div className="secret-brand">
          <BrandLockup />
        </div>
        {body}
      </main>
      <p className="secret-footer">
        {t("2keevoEncryptsTheseLinksIn")}
      </p>
      {/* Not once revealed: switching redraws the page and the secret is gone for good. */}
      {phase !== "open" && <LanguageSwitch />}
    </div>
  );
};

export default SecretLinkPage;
