import { afterAll, describe, expect, it, vi } from "vitest";
import i18n from "./index";
import { resetAccountSteps } from "../pages/auth/resetAccountSteps";
import { waitingNotice } from "../utils/emergencyVault";
import { OWNERSHIP_MESSAGES, ownershipMessage } from "../utils/ownership";
import { fieldLabel } from "./fieldLabel";

vi.mock("../configs/axios", () => ({ fetcherPost: vi.fn(), fetcherGet: vi.fn(), default: {} }));

// Sentences built from values: the ones most easily left half in English.
describe("composed sentences in French", () => {
  afterAll(() => i18n.changeLanguage("en"));

  const check = {
    email: "a@example.com",
    twoFactor: false,
    personalItems: 3,
    sharedWithOthers: 2,
    orphanedVaults: [{ companyName: "Acme", vaultId: 4 }],
    lockedSharedCollections: 1,
  };

  it("warns about an account reset entirely in French", async () => {
    await i18n.changeLanguage("fr");
    const text = resetAccountSteps(check).warnings.join(" ");
    expect(text).not.toMatch(/\b(the|you|them|vault|shared|people)\b/i);
  });

  it("says an emergency copy is not ready yet", async () => {
    await i18n.changeLanguage("fr");
    expect(waitingNotice(1, "Olga")).toMatch(/^1 élément .*Olga/);
    expect(waitingNotice(3, "Olga")).toMatch(/^3 éléments .*Olga/);
  });

  it("recognises the server's ownership refusals by code, in any language, and shows them in French", async () => {
    await i18n.changeLanguage("fr");
    for (const change of ["blocked_leave_company", "blocked_two_companies", "blocked_mixed"] as const) {
      expect(ownershipMessage({ response: { data: { code: change, message: "Texte français" } } })).toBe(OWNERSHIP_MESSAGES[change]);
      expect(ownershipMessage({ code: change })).toBe(OWNERSHIP_MESSAGES[change]);
    }
    // The same English text with another code (or none) is not a refusal.
    expect(ownershipMessage({ response: { data: { message: "An item can belong to only one company." } } })).toBeNull();
    expect(ownershipMessage("Something else")).toBeNull();
    expect(ownershipMessage(undefined)).toBeNull();
  });

  it("names the one-time code, which is stored in English", async () => {
    await i18n.changeLanguage("fr");
    expect(fieldLabel("One-time code")).toBe("Code à usage unique");
  });
});
