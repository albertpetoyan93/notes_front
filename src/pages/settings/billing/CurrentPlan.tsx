import { CheckOutlined, DownOutlined, MinusOutlined, RocketOutlined } from "@ant-design/icons";
import { Button, Dropdown, Modal, Tag } from "antd";
import { useBillingStore, type Billing, type Interval } from "../../../store/billingStore";
import { useVaultStore } from "../../../store/vaultStore";
import { fileSize } from "../../../utils/fileSize";
import { askIntervalSwitch, askRetryPayment } from "./intervalSwitch";
import { currencyOf,date, days, daysLeft, joinNames, monthlyCents, planLabel, perPeriod as formatPerPeriod, scrollToId, teamNames, useBusy, type PaidPlan } from "./format";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

/** The plan this person has now: what it costs, when it renews, and what it unlocks. */
const CurrentPlan = ({ billing }: { billing: Billing }) => {
  const { portal, setCancelled, payNow, familyLeave } = useBillingStore();
  const refreshVault = useVaultStore((state) => state.refresh);
  const { busy, run } = useBusy();
  const payments = billing.payments?.enabled;
  const own = billing.source === "own" ? billing.subscription : null;
  // A paid plan is billed in its own currency; otherwise prices show in the viewer's.
  const perPeriod = (monthly: number, interval: Interval) => formatPerPeriod(monthly, interval, currencyOf(own));
  const live = own?.live ? own : null;
  const paidPlan = billing.plan === "free" || billing.plan === "team" ? null : (billing.plan as PaidPlan);
  const interval = live?.interval || "year";
  const cost = paidPlan ? perPeriod(monthlyCents(billing, paidPlan, interval), interval) : "";

  let name = planLabel(billing.plan, billing.planName);
  let badge = t("currentPlan");
  let badgeColor: string | undefined;
  let line = t("freeForAsLongAs");
  let sub = t("everySecurityFeatureIsIncluded");

  if (billing.source === "team") {
    const teams = teamNames(billing);
    name = t("premiumFeatures");
    badge = teams.length > 1 ? t("throughYourCompanies") : t("through", { value: joinNames(teams) });
    badgeColor = "purple";
    line = teams.length > 1 ? t("teamPlansOfCoverYour", { value: joinNames(teams) }) : t("teamCoversYourVault", { company: joinNames(teams) });
    sub = t("youDontPayForA");
  } else if (billing.source === "family") {
    const organizer = billing.familyOrganizer || t("yourOrganizer");
    name = t("premiumFeatures");
    badge = t("throughFamily");
    badgeColor = "purple";
    line = t("familyCoversYourVault", { organizer });
    sub = t("yourItemsStayPrivateUnless");
  } else if (live) {
    if (live.status === "past_due") {
      badge = t("paymentFailed");
      badgeColor = "orange";
      line = t("costPaymentFailed", { cost });
      sub = t("updateYourCardByNothing", { value: date(live.graceEndsAt) });
    } else if (live.status === "trialing" && !live.paid) {
      badge = t("trialLeft", { value: days(daysLeft(live.trialEndsAt)) });
      badgeColor = "purple";
      line = t("freeUntil2", { value: date(live.trialEndsAt) });
      sub = paidPlan
        ? t("thenOrIfYouSubscribe", { value: perPeriod(monthlyCents(billing, paidPlan, "year"), "year"), value2: perPeriod(monthlyCents(billing, paidPlan, "month"), "month") })
        : t("nothingIsCharged");
    } else if (live.status === "complimentary") {
      badge = t("freeFrom2keevoLeft", { value: days(daysLeft(live.currentPeriodEnd)) });
      badgeColor = "purple";
      line = t("freeUntilAGiftFrom", { value: date(live.currentPeriodEnd) });
      sub = paidPlan
        ? t("nothingIsChargedToKeep", { value: perPeriod(monthlyCents(billing, paidPlan, "year"), "year"), value2: perPeriod(monthlyCents(billing, paidPlan, "month"), "month"), value3: date(live.currentPeriodEnd) })
        : t("nothingIsCharged");
    } else if (live.cancelAtPeriodEnd || live.status === "canceled") {
      badge = t("cancelled");
      line = t("paidFeaturesStayUntil", { value: date(live.currentPeriodEnd) });
      sub = t("afterThatYouMoveTo");
    } else {
      badge = interval === "year" ? t("yearly") : t("monthly");
      badgeColor = "green";
      const firstLater = !!live.trialEndsAt && new Date(live.trialEndsAt).getTime() > Date.now();
      line = firstLater ? t("costFirstPayment", { cost, date: date(live.trialEndsAt) }) : t("costRenews", { cost, date: date(live.currentPeriodEnd) });
      sub = firstLater
        ? t("nothingIsChargedUntilThen")
        : t("paidThroughStripeYourCard");
    }
  }

  const paid = !!live?.paid;
  const cancelling = !!live && (live.cancelAtPeriodEnd || live.status === "canceled");
  // Subscribed during the free days: the first charge waits for them to end, unless the
  // person chooses to pay today.
  const deferred =
    paid && !cancelling && live?.status === "trialing" && !!live.trialEndsAt && new Date(live.trialEndsAt).getTime() > Date.now();
  const startNow = () =>
    Modal.confirm({
      title: t("startYourPaidPlanToday"),
      content: t("yourFreeDaysEndNow", { cost, value: date(live?.trialEndsAt || null) }),
      okText: t("payNow"),
      cancelText: t("notNow"),
      onOk: () => run("charge", () => payNow(), t("paidPlanStarted")),
    });
  const other = interval === "year" ? "month" : "year";
  const cancel = () =>
    Modal.confirm({
      title: t("cancelYourPlan"),
      content: t("paidFeaturesStayUntilAfter", { value: date(live?.currentPeriodEnd || null) }),
      okText: t("cancelPlan"),
      okButtonProps: { danger: true },
      cancelText: t("keepIt"),
      onOk: () => run("cancel", () => setCancelled(true), t("cancelledAtTheEndOf")),
    });
  const leave = () =>
    Modal.confirm({
      title: t("leaveThisFamily"),
      content: t("yourVaultStaysYoursYou"),
      okText: t("leave"),
      okButtonProps: { danger: true },
      onOk: () =>
        run(
          "leave",
          async () => {
            await familyLeave();
            refreshVault();
          },
          t("youLeftTheFamily")
        ),
    });

  const menu = [
    { key: "portal", label: t("cardAndInvoices") },
    ...(!cancelling && live?.status !== "past_due" && paidPlan
      ? [{ key: "interval", label: other === "year" ? t("switchToYearly", { price: perPeriod(monthlyCents(billing, paidPlan, other), other) }) : t("switchToMonthly", { price: perPeriod(monthlyCents(billing, paidPlan, other), other) }) }]
      : []),
    cancelling ? { key: "resume", label: t("resumePlan") } : { key: "cancel", label: t("cancelPlan"), danger: true },
  ];
  const onMenu = ({ key }: { key: string }) => {
    if (key === "portal") run("portal", () => portal());
    if (key === "interval") askIntervalSwitch(other, run, undefined, planLabel(billing.plan, billing.planName));
    if (key === "resume") run("resume", () => setCancelled(false), t("yourPlanContinues"));
    if (key === "cancel") cancel();
  };

  const { limits, usage } = billing;
  const features = [
    {
      label: limits.collections === null ? t("unlimitedCollections") : t("collectionsOfUsed", { collections: usage.collections, collections2: limits.collections }),
      on: true,
      meter: limits.collections === null ? null : Math.min(100, (usage.collections / limits.collections) * 100),
    },
    { label: limits.sharePeople === null ? t("unlimitedSharing") : t("shareWithUpToPeople", { sharePeople: limits.sharePeople }), on: true },
    { label: t("shareEndDates"), on: limits.shareExpiry },
    { label: t("passwordHealth"), on: limits.passwordHealth },
    { label: t("emergencyAccess"), on: !!limits.emergencyAccess },
    ...(limits.storageBytes
      ? [
          {
            label: t("filesOfUsed", { value: fileSize(usage.storageBytes || 0), value2: fileSize(limits.storageBytes) }),
            on: true,
            meter: Math.min(100, ((usage.storageBytes || 0) / limits.storageBytes) * 100),
          },
        ]
      : []),
  ];

  return (
    <section className="billing-section" aria-labelledby="billing-plan">
      <h2 id="billing-plan" className="billing-label">
        {t("yourPlan")}
      </h2>
      <div className="billing-card billing-plan">
        <div className="billing-plan-head">
          <div className="billing-plan-text">
            <div className="billing-plan-name">
              <strong>{name}</strong>
              <Tag color={badgeColor}>{badge}</Tag>
            </div>
            <span className="billing-plan-line">{line}</span>
            <span className="billing-plan-sub">{sub}</span>
          </div>
          <div className="billing-plan-actions">
            {live?.status === "past_due" && paid && (
              <>
                <Button type="primary" loading={busy === "retry"} onClick={() => askRetryPayment(run, undefined, planLabel(billing.plan, billing.planName))}>
                  {t("tryAgain")}
                </Button>
                <Button loading={busy === "portal"} onClick={() => run("portal", () => portal())}>
                  {t("updateCard")}
                </Button>
              </>
            )}
            {(live?.status === "trialing" || live?.status === "complimentary") && !paid && payments && (
              <Button type="primary" onClick={() => scrollToId("billing-plans")}>
                {t("subscribe")}
              </Button>
            )}
            {billing.plan === "free" && !live && (
              <Button type="primary" icon={<RocketOutlined />} onClick={() => scrollToId("billing-plans")}>
                {t("upgrade")}
              </Button>
            )}
            {deferred && (
              <Button loading={busy === "charge"} onClick={startNow}>
                {t("payNow")}
              </Button>
            )}
            {paid && (
              <Dropdown trigger={["click"]} placement="bottomRight" menu={{ items: menu, onClick: onMenu }}>
                <Button loading={busy === "interval" || busy === "resume" || busy === "cancel" || (busy === "portal" && live?.status !== "past_due")}>
                  {t("manage")}{" "}<DownOutlined />
                </Button>
              </Dropdown>
            )}
            {billing.source === "family" && billing.family.membership && (
              <Button danger type="text" loading={busy === "leave"} onClick={leave}>
                {t("leaveFamily")}
              </Button>
            )}
          </div>
        </div>
        <ul className="billing-features">
          {features.map((feature) => (
            <li key={feature.label} className={feature.on ? "" : "is-off"}>
              <span className="billing-feature-line">
                {feature.on ? <CheckOutlined aria-label={t("included")} /> : <MinusOutlined aria-label={t("notIncluded")} />}
                {feature.label}
              </span>
              {feature.meter != null && (
                <span className="billing-meter" role="img" aria-label={feature.label}>
                  <span style={{ width: `${feature.meter}%` }} />
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default CurrentPlan;
