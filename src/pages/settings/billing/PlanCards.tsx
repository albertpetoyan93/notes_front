import { CheckOutlined } from "@ant-design/icons";
import { Button, Tag } from "antd";
import { useBillingStore, type Billing, type Interval } from "../../../store/billingStore";
import { useVaultStore } from "../../../store/vaultStore";
import { date, guessCurrency, money, monthlyCents, perPeriod, plural, taxNote, useBusy } from "./format";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

type Card = {
  id: "free" | "premium" | "family";
  name: string;
  features: string[];
  tag?: string;
  featured?: boolean;
  primary?: { label: string; key: string; run: () => Promise<unknown>; done?: string };
  link?: { label: string; key: string; run: () => Promise<unknown> };
  disabled?: string;
  note: string;
};

/** Free, Premium and Family side by side. The free trial is the first step; paying now is the link under it. */
const PlanCards = ({
  billing,
  interval,
  onInterval,
  picked,
  covered,
  onHide,
}: {
  billing: Billing;
  interval: Interval;
  onInterval: (interval: Interval) => void;
  picked: string | null;
  covered: boolean;
  onHide?: () => void;
}) => {
  const { startTrial, checkout } = useBillingStore();
  const refreshVault = useVaultStore((state) => state.refresh);
  const { busy, run } = useBusy();
  const payments = billing.payments?.enabled;
  const own = billing.source === "own" ? billing.subscription : null;
  const trialing = own?.live && own.status === "trialing" && !own.paid ? own.plan : null;
  // Free access from the 2keevo team: subscribing now starts paying when it ends.
  const free = own?.live && own.status === "complimentary" ? own.plan : null;

  const paid = (plan: "premium" | "family"): Card => {
    const monthly = monthlyCents(billing, plan, interval);
    const pay = { key: `pay-${plan}`, run: () => checkout(plan, interval) };
    const trialAvailable = billing.trials[plan];
    const base = {
      premium: {
        name: t("premium"),
        features: [t("unlimitedCollectionsAndSharing"), t("sharesThatEndOnA"), t("passwordHealthReport"), t("priorityEmailSupport")],
        featured: true,
      },
      family: {
        name: t("family"),
        features: [t("premiumFor6PrivateVaults"), t("aSharedFamilyCollection"), t("oneBill")],
      },
    }[plan];

    if (free === plan) {
      return {
        id: plan,
        ...base,
        tag: t("freeNow"),
        primary: payments ? { ...pay, label: t("subscribePayOn", { value: date(own?.currentPeriodEnd || null) }) } : undefined,
        note: payments ? t("yourFreeAccessKeepsRunning") : t("paidPlansOpenSoon"),
      };
    }
    if (trialing === plan) {
      return {
        id: plan,
        ...base,
        tag: t("onTrial"),
        primary: payments ? { ...pay, label: t("subscribePayOn", { value: date(own?.trialEndsAt || null) }) } : undefined,
        note: payments ? t("yourTrialKeepsRunningUntil") : t("paidPlansOpenSoon"),
      };
    }
    if (trialAvailable) {
      return {
        id: plan,
        ...base,
        tag: plan === "premium" ? t("mostPopular") : undefined,
        primary: {
          key: `trial-${plan}`,
          label: t("start14DayFreeTrial"),
          run: async () => {
            await startTrial(plan);
            refreshVault();
          },
          done: plan === "family" ? t("familyIsOnFor14") : t("premiumIsOnFor14"),
        },
        link: payments ? { ...pay, label: t("orSubscribeNow", { value: perPeriod(monthly, interval) }) } : undefined,
        note: plan === "family" ? t("noCardForTheTrial") : t("noCardForTheTrial2"),
      };
    }
    return {
      id: plan,
      ...base,
      tag: plan === "premium" ? t("mostPopular") : undefined,
      primary: payments ? { ...pay, label: interval === "year" ? t("subscribeYearly") : t("subscribeMonthly") } : undefined,
      disabled: payments ? undefined : t("trialUsedPaymentsOpenSoon"),
      note: guessCurrency() === "eur" || billing.payments?.tax ? taxNote() : t("cancelAnyTime"),
    };
  };

  const cards: Card[] = [
    ...(covered
      ? []
      : [
          {
            id: "free" as const,
            name: t("free"),
            features: [plural(2, "collection"), t("shareWithUpTo3"), t("everySecurityFeature")],
            tag: billing.plan === "free" ? t("current") : undefined,
            note: t("nothingToPayNoTime"),
          },
        ]),
    paid("premium"),
    paid("family"),
  ];

  const unit = (id: Card["id"]) => {
    if (id === "free") return t("forever");
    const yearly = interval === "year" ? `, ${t("amountBilledYearly", { price: money(monthlyCents(billing, id, "year") * 12), afterDiscount: "" })}` : "";
    return `${t("slashMonth")}${yearly}`;
  };

  return (
    <section id="billing-plans" className="billing-section" aria-labelledby="billing-plans-title">
      <div className="billing-section-head">
        <h2 id="billing-plans-title" className="billing-label">
          {covered ? t("aPlanOfYourOwn") : t("plans")}
        </h2>
        {payments && (
          <div className="billing-interval" role="radiogroup" aria-label={t("billingPeriod")}>
            {(["month", "year"] as Interval[]).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={interval === value}
                className={`billing-interval-option${interval === value ? " is-active" : ""}`}
                onClick={() => onInterval(value)}
              >
                {value === "year" ? t("yearly") : t("monthly")}
                {value === "year" && <span className="billing-interval-save">{t("saveUpTo28")}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      {covered && (
        <p className="billing-hint">
          {t("optionalYourVaultIsAlready")}{" "}
          {onHide && (
            <Button type="link" size="small" className="billing-inline-link" onClick={onHide}>
              {t("hide")}
            </Button>
          )}
        </p>
      )}
      <div className="plan-cards">
        {cards.map((card) => (
          <div
            key={card.id}
            id={`plan-${card.id}`}
            className={`plan-card${card.featured ? " is-featured" : ""}${picked === card.id ? " is-picked" : ""}`}
          >
            <div className="plan-card-head">
              <strong>{card.name}</strong>
              {card.tag && <Tag color={card.tag === "Current" ? undefined : "purple"}>{card.tag}</Tag>}
            </div>
            <div className="plan-price">
              <b>{card.id === "free" ? money(0) : money(monthlyCents(billing, card.id, interval))}</b>
              <span>{unit(card.id)}</span>
            </div>
            <ul>
              {card.features.map((feature) => (
                <li key={feature}>
                  <CheckOutlined aria-hidden /> {feature}
                </li>
              ))}
            </ul>
            {(card.primary || card.link || card.disabled) && (
              <div className="plan-card-actions">
                {card.primary && (
                  <Button
                    type="primary"
                    block
                    loading={busy === card.primary.key}
                    onClick={() => run(card.primary!.key, card.primary!.run, card.primary!.done)}
                  >
                    {card.primary.label}
                  </Button>
                )}
                {card.link && (
                  <Button type="link" block size="small" loading={busy === card.link.key} onClick={() => run(card.link!.key, card.link!.run)}>
                    {card.link.label}
                  </Button>
                )}
                {card.disabled && (
                  <Button block disabled>
                    {card.disabled}
                  </Button>
                )}
              </div>
            )}
            <p className="plan-card-note">{card.note}</p>
          </div>
        ))}
      </div>
    </section>
  );
};

export default PlanCards;
