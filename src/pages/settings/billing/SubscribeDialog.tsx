import { Modal, message } from "antd";
import { useEffect, useState } from "react";
import { useBillingStore, type Billing, type BillingCompany, type Interval } from "../../../store/billingStore";
import { currencyOf, date, daysLeft, money as formatMoney, monthlyCents, plural, taxNote, teamMonthly } from "./format";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

/** Subscribe a company to Team: monthly or yearly, with the exact total for its seats. */
const SubscribeDialog = ({
  billing,
  company,
  onClose,
}: {
  billing: Billing;
  company: BillingCompany | null;
  onClose: () => void;
}) => {
  const checkout = useBillingStore((state) => state.checkout);
  const [interval, setChoice] = useState<Interval>("year");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (company) setChoice((company.subscription?.interval as Interval | null) || "year");
  }, [company]);

  if (!company) return null;
  const members = company.members ?? 0;
  const seats = company.billedSeats ?? Math.max(2, members);
  const suspended = company.status === "suspended";
  const trial = company.subscription?.live && company.subscription.status === "trialing" ? company.subscription : null;
  const discount = company.discount?.status === "approved" ? company.discount.percent : 0;
  // A company that paid before stays in that currency.
  const currency = currencyOf(company.subscription);
  const money = (cents: number) => formatMoney(cents, currency);

  const options = (["year", "month"] as Interval[]).map((value) => {
    const monthly = teamMonthly(billing, company, value);
    return {
      value,
      label: value === "year" ? t("yearly") : t("monthly"),
      detail: `${t("perMemberAMonth", { price: money(monthlyCents(billing, "team", value)) })}${discount ? `, ${t("percentOff", { percent: discount })}` : ""}`,
      total: value === "year" ? t("perYearShort", { price: money(monthly * 12) }) : t("perMonthShort", { price: money(monthly) }),
    };
  });

  const go = async () => {
    setSaving(true);
    try {
      await checkout("team", interval, company.id);
    } catch (error: any) {
      message.error(error?.message || t("couldNotOpenCheckout"));
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      title={suspended ? t("reopen2", { name: company.name }) : t("subscribeToTeam", { name: company.name })}
      okText={t("continueToPayment")}
      confirmLoading={saving}
      onOk={go}
      onCancel={onClose}
      destroyOnClose
    >
      <div className="billing-dialog">
        <p className="billing-hint">
          {plural(members, "accepted member")}{t("billedFor")}{" "}{plural(seats, "seat")}{t("seatsFollowMembershipPendingInvites")}
        </p>
        <div role="radiogroup" aria-label={t("billingPeriod")} className="billing-options">
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={interval === option.value}
              className={`billing-option${interval === option.value ? " is-checked" : ""}`}
              onClick={() => setChoice(option.value)}
            >
              <span>
                <strong>{option.label}</strong>
                <span>{option.detail}</span>
              </span>
              <b>{option.total}</b>
            </button>
          ))}
        </div>
        <p className="billing-hint">
          {suspended
            ? t("theCompanyReopensAsSoon")
            : trial?.trialEndsAt && daysLeft(trial.trialEndsAt) > 2
              ? t("nothingIsChargedUntilThe", { value: date(trial.trialEndsAt) })
              : t("membersAddedLaterAreCharged")}
          {currency === "eur" || billing.payments?.tax ? ` ${taxNote(currency)}` : ""}
        </p>
      </div>
    </Modal>
  );
};

export default SubscribeDialog;
