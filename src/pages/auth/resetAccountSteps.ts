
import i18n from "../../i18n";

const t = i18n.getFixedT(null, "auth");

/** What POST /api/auth/e2e/reset-account/check answers for a valid reset link. */
export interface ResetAccountCheck {
  email: string;
  twoFactor: boolean;
  personalItems: number;
  sharedWithOthers: number;
  orphanedVaults: { companyName: string; vaultId: number }[];
  /** Companies whose vault recovery key only this person holds. */
  recoveryKeyLost?: string[];
  /** They run the family collection: nobody else can give its key back. */
  familyCollectionLocked?: boolean;
  /** Their shared, end-to-end collections: their people keep them, they can't open them. */
  lockedSharedCollections?: number;
}

/** The warnings shown before an account reset, and whether a 2FA code is needed. */
export const resetAccountSteps = (check: ResetAccountCheck) => {
  const warnings = [
    check.personalItems > 0
      ? t("yourPersonalItemsWillBe", { personalItems: check.personalItems })
      : t("yourPersonalItemsWillBe2"),
  ];
  if (check.sharedWithOthers > 0) {
    warnings.push(t("sharedItemsLostToo", { count: check.sharedWithOthers }));
  }
  if (check.orphanedVaults.length) {
    const list = check.orphanedVaults.map((vault) => t("companyVaultNumber", { company: vault.companyName, number: vault.vaultId })).join(", ");
    warnings.push(t("youreTheOnlyOneWho", { list }));
  }
  for (const company of check.recoveryKeyLost || []) {
    warnings.push(t("youreTheOnlyOneHolding", { company }));
  }
  if (check.lockedSharedCollections) {
    const n = check.lockedSharedCollections;
    warnings.push(
      t("lockedSharedCollections", { count: n })
    );
  }
  if (check.familyCollectionLocked) {
    warnings.push(t("youRunYourFamilysShared"));
  }
  return {
    warnings,
    needsTwoFactor: check.twoFactor,
    twoFactorNote: check.twoFactor ? t("youGetOneTryA") : null,
  };
};
