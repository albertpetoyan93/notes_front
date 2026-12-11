import { leakCounts } from "./breachCheck";
import i18n from "../i18n";

const t = i18n.getFixedT(null, "auth");

/**
 * Is a password strong enough to be a master password? It now protects the
 * whole vault, and someone holding stolen data could try to guess it offline,
 * so the bar is higher than for a normal sign-in password.
 */
export const masterPasswordProblems = async (password: string) => {
  const problems: string[] = [];
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((rule) => rule.test(password)).length;
  if (password.length < 12) problems.push(t("needLength"));
  else if (password.length < 16 && classes < 3) {
    problems.push(t("needMix"));
  }
  if (!problems.length) {
    try {
      // Have I Been Pwned, k-anonymity: only 5 characters of a hash leave the browser.
      const counts = await leakCounts([password]);
      if ((counts.get(password) || 0) > 0) problems.push(t("needUnleaked"));
    } catch {
      /* Offline: the length rules still apply. */
    }
  }
  return problems;
};
