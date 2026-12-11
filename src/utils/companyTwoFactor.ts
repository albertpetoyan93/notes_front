
import i18n from "../i18n";

const t = i18n.getFixedT(null, "company");

/** How the company 2FA rule is described everywhere (F15): a passkey counts. */
export const twoFactorWays = () => t("twoFactorWays");

/**
 * After creating a company. New companies require two-factor sign-in, unless the
 * creator doesn't use it yet (they'd be locked out): then they're told how to turn it on.
 */
export const newCompanyNotice = (policies: { require2fa?: boolean | null } | null | undefined) =>
  policies?.require2fa
    ? null
    : t("setUpTwoFactorThenRule", { ways: twoFactorWays() });
