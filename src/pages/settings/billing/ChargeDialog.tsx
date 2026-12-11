import { CreditCardOutlined, ReloadOutlined, SwapOutlined } from "@ant-design/icons";
import { Alert, Button, Modal, message } from "antd";
import { useState } from "react";
import { useBillingStore } from "../../../store/billingStore";
import { date, money as formatMoney, type Currency } from "./format";
import { cardLabel, useChargeDialog } from "./intervalSwitch";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

type Row = { label: string; detail?: string; cents: number; minus?: boolean };

const period = (start: string | null, end: string | null) => (start && end ? `${date(start)} – ${date(end)}` : undefined);

/**
 * Confirm before money moves: switching monthly ↔ yearly, or paying a failed payment again.
 * A receipt (new price, credit for unused time, discount), the total due today, the card it
 * goes on, and when the plan renews. Amounts come from Stripe's own preview.
 */
const ChargeDialog = () => {
  const { request, close } = useChargeDialog();
  const { changeInterval, retryPayment, portal } = useBillingStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!request) return null;
  const { preview } = request;
  const money = (cents: number) => formatMoney(cents, preview.currency as Currency);
  const interval = request.kind === "interval" ? request.to : request.preview.interval;
  const yearly = interval === "year";
  const trialEndsAt = request.kind === "interval" ? request.preview.trialEndsAt : null;
  const due = preview.amountCents;
  // Moving to monthly can leave more credit than the first month costs: it stays for later.
  const leftover = Math.max(0, preview.creditCents + preview.discountCents - preview.priceCents);

  const rows: Row[] = [];
  if (preview.priceCents > 0) {
    rows.push({
      label: yearly ? t("planYearly", { plan: request.planName }) : t("planMonthly", { plan: request.planName }),
      detail: period(preview.periodStart, preview.periodEnd),
      cents: preview.priceCents,
    });
  }
  if (preview.creditCents > 0) {
    rows.push({
      label: request.kind === "interval" ? yearly ? t("unusedTimeMonthly") : t("unusedTimeYearly") : t("credit"),
      cents: preview.creditCents,
      minus: true,
    });
  }
  if (preview.discountCents > 0) rows.push({ label: t("discount"), cents: preview.discountCents, minus: true });

  const title =
    request.kind === "retry" ? t("payTheFailedPayment") : yearly ? t("switchToYearlyBilling") : t("switchToMonthlyBilling");
  const subtitle =
    request.kind === "retry"
      ? t("yourLastPaymentDidntGo")
      : yearly
        ? t("billedOnceAYear", { plan: request.planName })
        : t("billedEveryMonth", { plan: request.planName });

  let note: string;
  if (trialEndsAt) {
    note = t("nothingIsChargedDuringYour", { value: date(trialEndsAt) });
  } else if (request.kind === "retry") {
    note = t("ifThisCardNoLonger");
  } else if (leftover > 0) {
    note = t("theRemainingOfCreditIs", { value: money(leftover) });
  } else {
    note = preview.periodEnd ? t("renewsOn", { value: date(preview.periodEnd) }) : t("renewsAutomatically");
  }

  const confirmLabel = due > 0 ? t("pay", { value: money(due) }) : t("switch");
  const cancelLabel = request.kind === "retry" ? t("notNow") : yearly ? t("keepMonthly") : t("keepYearly");

  const finish = () => {
    setError("");
    setBusy(false);
    close();
  };

  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      if (request.kind === "retry") {
        await retryPayment(request.companyId);
        message.success(t("paidThankYou"));
      } else {
        await changeInterval(request.to, request.companyId, request.preview.prorationDate);
        message.success(yearly ? t("youreOnYearlyBillingNow") : t("youreOnMonthlyBillingNow"));
      }
      finish();
    } catch (err: any) {
      // Stay open: the reason (a declined card…) belongs next to the button that failed.
      setError(err?.message || t("somethingWentWrongNothingWas"));
      setBusy(false);
    }
  };

  const changeCard = async () => {
    setBusy(true);
    try {
      await portal(request.companyId);
    } catch (err: any) {
      setError(err?.message || t("couldNotOpenYourCard"));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      centered
      width={440}
      footer={null}
      onCancel={() => !busy && finish()}
      maskClosable={!busy}
      className="charge-dialog"
      destroyOnClose
    >
      <div className="charge-head">
        <span className={`charge-icon${request.kind === "retry" ? " is-warn" : ""}`} aria-hidden>
          {request.kind === "retry" ? <ReloadOutlined /> : <SwapOutlined />}
        </span>
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
      </div>

      <div className="charge-receipt">
        {rows.map((row) => (
          <div className="charge-row" key={row.label}>
            <div>
              <span>{row.label}</span>
              {row.detail && <small>{row.detail}</small>}
            </div>
            <span className={row.minus ? "is-minus" : ""}>
              {row.minus ? "−" : ""}
              {money(row.cents)}
            </span>
          </div>
        ))}
        <div className="charge-total">
          <span>{request.kind === "retry" ? t("dueNow") : t("dueToday")}</span>
          <strong>{money(due)}</strong>
        </div>
        {preview.taxCents > 0 && <small className="charge-tax">{t("includesVat", { value: money(preview.taxCents) })}</small>}
      </div>

      {(due > 0 || trialEndsAt) && (
        <div className="charge-card">
          <CreditCardOutlined aria-hidden />
          <span>{cardLabel(preview.card)}</span>
          <Button type="link" size="small" onClick={changeCard} disabled={busy}>
            {t("change")}
          </Button>
        </div>
      )}

      <p className="charge-note">{note}</p>

      {error && <Alert type="error" showIcon message={error} className="charge-error" />}

      <div className="charge-actions">
        <Button onClick={finish} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button type="primary" onClick={confirm} loading={busy}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
};

export default ChargeDialog;
