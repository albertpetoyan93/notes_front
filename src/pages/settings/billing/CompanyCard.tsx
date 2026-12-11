import { BankOutlined, MoreOutlined } from "@ant-design/icons";
import { Button, Dropdown, Modal, Tag } from "antd";
import { useBillingStore, type Billing, type BillingCompany } from "../../../store/billingStore";
import { exportCompanyItems } from "./companyActions";
import { askIntervalSwitch, askRetryPayment } from "./intervalSwitch";
import { currencyOf, date, days, daysLeft, money as formatMoney, plural, teamMonthly, useBusy } from "./format";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

// "nonprofit" and "school" are stored values; these are their names inside a sentence.
const kindLabel = (kind: "nonprofit" | "school") => (kind === "school" ? t("kindSchool") : t("kindNonprofit"));

type Fact = { label: string; value: string; detail?: string };

/** One company's Team: where it stands, seats, what it costs, and what the owner can do. */
const CompanyCard = ({
  billing,
  company,
  onSubscribe,
  onAskDiscount,
}: {
  billing: Billing;
  company: BillingCompany;
  onSubscribe: (company: BillingCompany) => void;
  onAskDiscount: (company: BillingCompany) => void;
}) => {
  const { portal, setCancelled, startTrial } = useBillingStore();
  const { busy, run } = useBusy();
  const payments = billing.payments?.enabled;
  const owner = company.role === "owner";
  const suspended = company.status === "suspended";
  const team = company.subscription?.live ? company.subscription : null;
  // A paid Team is billed in its own currency; otherwise prices show in the viewer's.
  const money = (cents: number) => formatMoney(cents, currencyOf(company.subscription));
  const paid = !!team?.paid;
  const interval = team?.interval || "year";
  const cancelling = !!team && (team.cancelAtPeriodEnd || team.status === "canceled");
  const discounted = company.discount?.status === "approved";
  const afterDiscount = discounted ? t("afterDiscount", { percent: company.discount!.percent }) : "";
  const members = company.members ?? 0;
  const seats = company.billedSeats ?? Math.max(2, members);
  const seatsFact: Fact = {
    label: t("seats"),
    value: plural(members, "member"),
    detail: seats > members ? t("billedForMinimum2", { seats }) : t("billedForInvitesAreFree", { seats }),
  };
  const yearlyLine = (monthly: number) => t("perMonthShort", { price: money(monthly) });

  let tag = { label: t("noPlan"), color: undefined as string | undefined };
  let facts: Fact[];
  if (suspended) {
    tag = { label: t("suspended"), color: "red" };
    facts = [
      { label: t("suspended"), value: t("since", { value: date(company.suspendedAt) }), detail: t("teamEndedUnpaid") },
      {
        label: t("companyItems"),
        value: t("hiddenKept"),
        detail: company.markedForRemovalAt ? t("mayBeRemovedExportThem") : t("personalVaultsArentAffected"),
      },
      { label: t("toReopen"), value: yearlyLine(teamMonthly(billing, company, "year")), detail: t("seatsBilledYearly", { seats: plural(seats, "seat"), afterDiscount }) },
    ];
  } else if (team && !paid && team.status === "trialing") {
    tag = { label: t("teamTrial"), color: "purple" };
    facts = [
      { label: t("trial"), value: t("timeLeft", { value: days(daysLeft(team.trialEndsAt)) }), detail: t("ends", { value: date(team.trialEndsAt) }) },
      seatsFact,
      {
        label: t("afterTheTrial"),
        value: yearlyLine(teamMonthly(billing, company, "year")),
        detail: t("billedYearlyOrMonthly", { value: money(teamMonthly(billing, company, "month")), afterDiscount }),
      },
    ];
  } else if (team && !paid && team.status === "complimentary") {
    tag = { label: t("teamFreeFrom2keevo"), color: "purple" };
    facts = [
      { label: t("freeUntil"), value: date(team.currentPeriodEnd), detail: t("timeLeftGift", { value: days(daysLeft(team.currentPeriodEnd)) }) },
      seatsFact,
      {
        label: t("afterThat"),
        value: yearlyLine(teamMonthly(billing, company, "year")),
        detail: t("ifYouSubscribeBilledYearly", { value: money(teamMonthly(billing, company, "month")), afterDiscount }),
      },
    ];
  } else if (team && paid) {
    const monthly = teamMonthly(billing, company, interval);
    const firstPayment = team.trialEndsAt && new Date(team.trialEndsAt).getTime() > Date.now();
    tag = team.status === "past_due"
      ? { label: t("paymentFailed"), color: "orange" }
      : { label: interval === "year" ? t("teamYearly") : t("teamMonthly"), color: "green" };
    facts = [
      team.status === "past_due"
        ? { label: t("paymentFailed"), value: t("fixBy", { value: date(team.graceEndsAt) }), detail: t("graceLeft", { value: days(daysLeft(team.graceEndsAt)) }) }
        : cancelling
          ? { label: t("ends2"), value: date(team.currentPeriodEnd), detail: t("cancelledTeamStays") }
          : firstPayment
            ? { label: t("firstPayment"), value: date(team.trialEndsAt), detail: t("subscribedDuringTheTrial") }
            : { label: t("renews"), value: date(team.currentPeriodEnd), detail: t("paidThroughStripe") },
      seatsFact,
      {
        label: t("cost"),
        value: t("perMonthShort", { price: money(monthly) }),
        detail: interval === "year" ? t("amountBilledYearly", { price: money(monthly * 12), afterDiscount }) : t("billedMonthly", { afterDiscount }),
      },
    ];
  } else {
    facts = [
      { label: t("plan"), value: t("none"), detail: t("companyCollectionsNeedTeam") },
      seatsFact,
      { label: t("withTeam"), value: yearlyLine(teamMonthly(billing, company, "year")), detail: t("billedYearly", { afterDiscount }) },
    ];
  }

  const other = interval === "year" ? "month" : "year";
  const cancel = () =>
    Modal.confirm({
      title: t("cancelTeamFor", { name: company.name }),
      content: t("teamStaysUntilAfterThat", { value: date(team?.currentPeriodEnd || null) }),
      okText: t("cancelTeam"),
      okButtonProps: { danger: true },
      cancelText: t("keepIt"),
      onOk: () => run("cancel", () => setCancelled(true, company.id), t("teamCancelledAtTheEnd")),
    });

  const menu = owner
    ? [
        ...(paid && !cancelling && team?.status !== "past_due"
          ? [{ key: "interval", label: other === "year" ? t("switchToYearlyPerMonth", { price: money(teamMonthly(billing, company, other)) }) : t("switchToMonthlyPerMonth", { price: money(teamMonthly(billing, company, other)) }) }]
          : []),
        ...(paid && cancelling ? [{ key: "resume", label: t("resumeTeam") }] : []),
        ...(paid ? [{ key: "portal", label: team?.status === "past_due" ? t("updateCard") : t("cardAndInvoices") }] : []),
        { key: "export", label: t("exportCompanyItems") },
        ...(!company.discount && !suspended ? [{ key: "discount", label: t("askForTheNonprofitOr") }] : []),
        ...(paid && !cancelling ? [{ key: "cancel", label: t("cancelTeam"), danger: true }] : []),
      ]
    : [];
  const onMenu = ({ key }: { key: string }) => {
    if (key === "interval")
      askIntervalSwitch(other, run, company.id, t("companyTeam", { company: company.name }));
    if (key === "resume") run("resume", () => setCancelled(false, company.id), t("teamContinues"));
    if (key === "portal") run("portal", () => portal(company.id));
    if (key === "export") run("export", () => exportCompanyItems(company));
    if (key === "discount") onAskDiscount(company);
    if (key === "cancel") cancel();
  };

  // One main action, by state; everything rarer is in the menu.
  let primary: { key: string; label: string; onClick: () => void } | null = null;
  if (owner) {
    if (suspended && payments) primary = { key: "reopen", label: t("subscribeAndReopen"), onClick: () => onSubscribe(company) };
    else if (paid && team?.status === "past_due") primary = { key: "retry", label: t("tryAgain"), onClick: () => askRetryPayment(run, company.id, t("companyTeam", { company: company.name })) };
    else if (paid && cancelling) primary = { key: "resume", label: t("resumeTeam"), onClick: () => run("resume", () => setCancelled(false, company.id), t("teamContinues")) };
    else if (!paid && payments && !suspended) primary = { key: "subscribe", label: t("subscribe"), onClick: () => onSubscribe(company) };
  }
  const menuItems = menu.filter((item) => item.key !== primary?.key);

  const notes: string[] = [];
  if (!owner) notes.push(t("youreAnAdminHereOnly", { name: company.name }));
  if (company.discount?.status === "pending") notes.push(t("yourDiscountRequestIsBeing", { kind: kindLabel(company.discount.kind) }));

  return (
    <div className="billing-card company-card">
      <div className="company-card-head">
        <span className="company-card-icon" aria-hidden>
          <BankOutlined />
        </span>
        <div className="company-card-name">
          <strong>{company.name}</strong>
          <Tag color={tag.color}>{tag.label}</Tag>
          {discounted && (
            <Tag color="green">
              {t("off", { percent: company.discount!.percent, kind: kindLabel(company.discount!.kind) })}
            </Tag>
          )}
        </div>
        <div className="company-card-actions">
          {owner && company.canStartTrial && !team && !suspended && (
            <Button
              loading={busy === "trial"}
              onClick={() => run("trial", () => startTrial("team", company.id), t("teamIsOnFor14"))}
            >
              {t("startTeamTrial")}
            </Button>
          )}
          {suspended && owner && (
            <Button loading={busy === "export"} onClick={() => run("export", () => exportCompanyItems(company))}>
              {t("exportItems")}
            </Button>
          )}
          {primary && (
            <Button type="primary" loading={busy === primary.key} onClick={primary.onClick}>
              {primary.label}
            </Button>
          )}
          {menuItems.filter((item) => !(suspended && item.key === "export")).length > 0 && (
            <Dropdown
              trigger={["click"]}
              placement="bottomRight"
              menu={{ items: menuItems.filter((item) => !(suspended && item.key === "export")), onClick: onMenu }}
            >
              <Button
                icon={<MoreOutlined />}
                aria-label={t("moreFor", { name: company.name })}
                loading={busy === "interval" || busy === "cancel" || (busy === "portal" && primary?.key !== "portal") || (busy === "export" && !suspended)}
              />
            </Dropdown>
          )}
        </div>
      </div>
      <dl className="company-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>
              <strong>{fact.value}</strong>
              {fact.detail && <span>{fact.detail}</span>}
            </dd>
          </div>
        ))}
      </dl>
      {notes.map((note) => (
        <p key={note} className="billing-hint">
          {note}
        </p>
      ))}
    </div>
  );
};

export default CompanyCard;
