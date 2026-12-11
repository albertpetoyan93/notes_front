import { InfoCircleFilled, WarningFilled } from "@ant-design/icons";
import { Button } from "antd";
import type { ReactNode } from "react";
import { useBillingStore, type Billing, type BillingCompany } from "../../../store/billingStore";
import { useVaultStore } from "../../../store/vaultStore";
import { exportCompanyItems, shareFamilyCollection, waitingForCollection } from "./companyActions";
import { date, days, daysLeft, FREE_SOON_DAYS, isComplimentary, scrollToId, SOON_DAYS, planLabel, plural, useBusy } from "./format";
import i18n from "../../../i18n";

const t = i18n.getFixedT(null, "billing");

type Action = { key: string; label: string; run: () => Promise<unknown>; done?: string; primary?: boolean };
type Item = { key: string; tone: "warn" | "info"; title: string; text: ReactNode; actions: Action[] };


/**
 * Everything that needs doing, on top: failed payments, suspended companies, ending trials, invites.
 * `companyId` null shows the person's own items; a company id shows only that company's.
 */
const AttentionList = ({
  billing,
  companyId,
  onSubscribeCompany,
}: {
  billing: Billing;
  companyId: number | null;
  onSubscribeCompany: (company: BillingCompany) => void;
}) => {
  const { portal, familyAccept, familyDecline, familyCollection } = useBillingStore();
  const refreshVault = useVaultStore((state) => state.refresh);
  const { busy, run } = useBusy();
  const payments = billing.payments?.enabled;
  const items: Item[] = [];
  const personal = companyId === null;
  const own = personal && billing.source === "own" ? billing.subscription : null;

  if (own?.live && own.status === "past_due") {
    items.push({
      key: "own-failed",
      tone: "warn",
      title: t("yourPaymentDidntGoThrough", { planName: planLabel(billing.plan, billing.planName) }),
      text: t("everythingKeepsWorkingUntilUpdate", { value: date(own.graceEndsAt), value2: days(daysLeft(own.graceEndsAt)), planName: planLabel(billing.plan, billing.planName) }),
      actions: [{ key: "own-card", label: t("updateCard"), run: () => portal(), primary: true }],
    });
  }
  if (own?.live && own.status === "trialing" && !own.paid && daysLeft(own.trialEndsAt) <= SOON_DAYS) {
    const left = daysLeft(own.trialEndsAt);
    items.push({
      key: "own-trial",
      tone: "info",
      title: left ? t("yourTrialEndsIn", { planName: planLabel(billing.plan, billing.planName), value: days(left) }) : t("yourTrialEndsToday", { planName: planLabel(billing.plan, billing.planName) }),
      text: payments
        ? t("nothingIsChargedSubscribeNow", { value: date(own.trialEndsAt) })
        : t("whenItEndsYouMove"),
      actions: payments
        ? [{ key: "own-sub", label: t("chooseAPlan"), run: async () => scrollToId("billing-plans"), primary: true }]
        : [],
    });
  }

  if (isComplimentary(own) && daysLeft(own!.currentPeriodEnd) <= FREE_SOON_DAYS) {
    const left = daysLeft(own!.currentPeriodEnd);
    items.push({
      key: "own-free",
      tone: "info",
      title: left ? t("yourFreeEndsIn", { planName: planLabel(billing.plan, billing.planName), value: days(left) }) : t("yourFreeEndsToday", { planName: planLabel(billing.plan, billing.planName) }),
      text: payments
        ? t("subscribeNowToKeepIt", { value: date(own!.currentPeriodEnd) })
        : t("whenItEndsYouMove"),
      actions: payments
        ? [{ key: "own-free-sub", label: t("chooseAPlan"), run: async () => scrollToId("billing-plans"), primary: true }]
        : [],
    });
  }

  for (const invite of personal ? billing.family.invites : []) {
    items.push({
      key: `invite-${invite.id}`,
      tone: "info",
      title: t("invitedYouToTheirFamily", { organizer: invite.organizer }),
      text: t("youdGetPremiumThroughTheir", { value: invite.expiresAt ? ` ${t("expiresOn", { value: date(invite.expiresAt) })}` : "" }),
      actions: [
        { key: `decline-${invite.id}`, label: t("decline"), run: () => familyDecline(invite.id) },
        {
          key: `accept-${invite.id}`,
          label: t("join"),
          primary: true,
          done: t("welcomeToTheFamily"),
          run: async () => {
            await familyAccept(invite.id);
            refreshVault();
          },
        },
      ],
    });
  }

  const organizer = personal ? billing.family.organizer : null;
  if (organizer && !organizer.live) {
    items.push({
      key: "family-ended",
      tone: "warn",
      title: t("yourFamilyPlanHasEnded"),
      text: t("yourFamilyIsOnThe"),
      actions: payments ? [{ key: "family-sub", label: t("seeFamily"), run: async () => scrollToId("plan-family"), primary: true }] : [],
    });
  }
  const waiting = waitingForCollection(billing.family);
  if (organizer?.live && waiting.length) {
    const who = waiting.length === 1 ? waiting[0].email : plural(waiting.length, "person");
    items.push({
      key: "family-share",
      tone: "info",
      title: t("joinedYourFamily", { who }),
      text: organizer.collection
        ? t("shareTheFamilyCollectionSo")
        : t("createTheFamilyCollectionTo"),
      actions: [
        organizer.collection
          ? { key: "family-share", label: t("shareCollection"), primary: true, done: t("familyCollectionShared"), run: () => shareFamilyCollection(billing.family) }
          : {
              key: "family-create",
              label: t("createCollection"),
              primary: true,
              done: t("familyCollectionCreated"),
              run: async () => {
                await familyCollection({ name: t("family") });
                refreshVault();
              },
            },
      ],
    });
  }

  for (const company of billing.companies) {
    if (company.id !== companyId || company.role !== "owner") continue;
    const team = company.subscription?.live ? company.subscription : null;
    if (company.status === "suspended") {
      items.push({
        key: `suspended-${company.id}`,
        tone: "warn",
        title: t("isSuspended", { name: company.name }),
        text: company.markedForRemovalAt
          ? t("unpaidFor90DaysIts")
          : t("itsItemsAreHiddenFrom"),
        actions: [
          { key: `export-${company.id}`, label: t("exportItems"), run: () => exportCompanyItems(company) },
          ...(payments
            ? [{ key: `reopen-${company.id}`, label: t("reopen"), primary: true, run: async () => onSubscribeCompany(company) }]
            : []),
        ],
      });
    } else if (team?.status === "past_due") {
      items.push({
        key: `failed-${company.id}`,
        tone: "warn",
        title: t("sPaymentDidntGoThrough", { name: company.name }),
        text: t("teamKeepsWorkingUntilUpdate", { value: date(team.graceEndsAt), value2: days(daysLeft(team.graceEndsAt)) }),
        actions: [{ key: `card-${company.id}`, label: t("updateCard"), primary: true, run: () => portal(company.id) }],
      });
    } else if (team?.status === "trialing" && !team.paid && daysLeft(team.trialEndsAt) <= SOON_DAYS) {
      items.push({
        key: `trial-${company.id}`,
        tone: "info",
        title: t("sTeamTrialEndsIn", { name: company.name, value: days(daysLeft(team.trialEndsAt)) }),
        text: t("subscribeToKeepTheCompany"),
        actions: payments
          ? [{ key: `sub-${company.id}`, label: t("subscribe"), primary: true, run: async () => onSubscribeCompany(company) }]
          : [],
      });
    } else if (isComplimentary(team) && daysLeft(team!.currentPeriodEnd) <= FREE_SOON_DAYS) {
      items.push({
        key: `free-${company.id}`,
        tone: "info",
        title: t("sFreeTeamEndsIn", { name: company.name, value: days(daysLeft(team!.currentPeriodEnd)) }),
        text: t("subscribeToKeepTheCompany2", { value: date(team!.currentPeriodEnd) }),
        actions: payments
          ? [{ key: `free-sub-${company.id}`, label: t("subscribe"), primary: true, run: async () => onSubscribeCompany(company) }]
          : [],
      });
    }
  }

  if (!items.length) return null;

  return (
    <section className="billing-section" aria-labelledby="billing-attention">
      <h2 id="billing-attention" className="billing-label">
        {t("needsAttention2")}
      </h2>
      {items.map((item) => (
        <div key={item.key} className={`billing-attention is-${item.tone}`}>
          {item.tone === "warn" ? <WarningFilled aria-hidden /> : <InfoCircleFilled aria-hidden />}
          <div className="billing-attention-text">
            <strong>{item.title}</strong>
            <span>{item.text}</span>
          </div>
          {item.actions.length > 0 && (
            <div className="billing-attention-actions">
              {item.actions.map((action) => (
                <Button
                  key={action.key}
                  type={action.primary ? "primary" : "text"}
                  loading={busy === action.key}
                  onClick={() => run(action.key, action.run, action.done)}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
};

export default AttentionList;
