import { Button } from "antd";
import { AlertOutlined, CloseOutlined } from "@ant-design/icons";
import type { BreachAlert } from "../../utils/breachAlerts";
import { leakedSummary } from "../../utils/breachAlerts";
import { Trans } from "react-i18next";
import i18n from "../../i18n";
import { formatDate, formatNumber } from "../../i18n/format";

const t = i18n.getFixedT(null, "items");

// Breach alerts in the vault (docs/features/breach-alerts.md). Data: Have I Been Pwned (CC BY 4.0).
const HIBP = "https://haveibeenpwned.com/PwnedWebsites";

const when = (alert: BreachAlert) => {
  const date = alert.breach.breachDate || alert.breach.addedDate;
  return formatDate(date, { day: "numeric", month: "short", year: "numeric" });
};

const logins = (n: number) => t("logins", { count: n });

interface Actions {
  onChangePassword: (noteId: number) => void;
  onDismiss: (breachName: string) => void;
}

/** One line at the top of the vault for the newest alert; "See all" opens Security health. */
export const BreachBanner = ({
  alerts,
  onChangePassword,
  onDismiss,
  onSeeAll,
}: Actions & { alerts: BreachAlert[]; onSeeAll: () => void }) => {
  const first = alerts[0];
  if (!first) return null;
  return (
    <div className="breach-banner" role="alert">
      <AlertOutlined className="breach-banner-icon" />
      <span className="breach-banner-text">
        <Trans t={t} i18nKey="breachedBanner" values={{ title: first.breach.title, date: when(first), logins: logins(first.items.length) }} components={{ strong: <strong /> }} />
        {alerts.length > 1 && (
          <>
            {" "}
            <button type="button" className="breach-link" onClick={onSeeAll}>
              {t("more", { value: alerts.length - 1 })}
            </button>
          </>
        )}
      </span>
      <span className="breach-banner-actions">
        <Button size="small" type="primary" danger onClick={() => onChangePassword(first.items[0].id)}>
          {t("changePassword")}
        </Button>
        <Button
          size="small"
          type="text"
          icon={<CloseOutlined />}
          aria-label={t("dismissTheAlert", { title: first.breach.title })}
          onClick={() => onDismiss(first.breach.name)}
        />
      </span>
    </div>
  );
};

/** "Breached sites" in Security health: every alert, what leaked, and the matching logins. */
export const BreachedSites = ({
  alerts,
  onChangePassword,
  onDismiss,
  onOpen,
}: Actions & { alerts: BreachAlert[]; onOpen: (noteId: number) => void }) => (
  <section className="breached-sites" aria-label={t("breachedSites")}>
    <div className="breached-sites-head">
      <strong>{t("breachedSites")}</strong>
      <span>
        {alerts.length
          ? t("sitesBreached", { count: alerts.length })
          : t("noneOfTheSitesYou")}
      </span>
    </div>
    {alerts.map((alert) => (
      <div key={alert.breach.name} className="breached-site">
        <div className="breached-site-main">
          <span className="breached-site-title">
            {alert.breach.title}
            {!alert.breach.isVerified && <span className="breached-site-tag">{t("unverified")}</span>}
          </span>
          <span className="breached-site-sub">
            {t("leakedLine", { date: when(alert), what: leakedSummary(alert.breach.dataClasses) })}
            {alert.breach.pwnCount > 0 && ` · ${t("accounts", { count: alert.breach.pwnCount, formatted: formatNumber(alert.breach.pwnCount) })}`}
          </span>
          <span className="breached-site-items">
            {alert.items.map((item) => (
              <button key={item.id} type="button" className="breach-link" onClick={() => onOpen(item.id)}>
                {item.title}
              </button>
            ))}
          </span>
        </div>
        <span className="breached-site-actions">
          <Button size="small" type="primary" danger onClick={() => onChangePassword(alert.items[0].id)}>
            {t("changePassword")}
          </Button>
          <Button size="small" type="text" onClick={() => onDismiss(alert.breach.name)}>
            {t("dismiss")}
          </Button>
        </span>
      </div>
    ))}
    <p className="breached-sites-source">
      <Trans t={t} i18nKey="breachListFromHaveI" components={{ a: <a href={HIBP} target="_blank" rel="noopener noreferrer" /> }} />
    </p>
  </section>
);

const NEWS_KEY = "2keevo.news.breach-alerts";

/** Whether the one-time "New: breach alerts" note was closed in this browser. */
export const breachNewsSeen = () => {
  try {
    return localStorage.getItem(NEWS_KEY) === "1";
  } catch {
    return false;
  }
};

/** A one-time note announcing breach alerts (Nov 2026); closing it hides it for good. */
export const BreachNews = ({ onOpen, onClose }: { onOpen: () => void; onClose: () => void }) => {
  const close = () => {
    try {
      localStorage.setItem(NEWS_KEY, "1");
    } catch {
      /* Private mode: it just shows again next time. */
    }
    onClose();
  };
  return (
    <div className="breach-news" role="status">
      <AlertOutlined className="breach-banner-icon" />
      <span className="breach-banner-text">
        <Trans t={t} i18nKey="newFreeBreachAlerts2keevo" components={{ strong: <strong /> }} />{" "}
        <button type="button" className="breach-link" onClick={onOpen}>
          {t("seeYourSites")}
        </button>
      </span>
      <Button size="small" type="text" icon={<CloseOutlined />} aria-label={t("close")} onClick={close} />
    </div>
  );
};
