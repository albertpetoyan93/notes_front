
import i18n from "../i18n";

const t = i18n.getFixedT(null, "company");

// Who owns an item (company-owned work items). Mirrors the server's rules in
// notes_back/src/services/workItems.ts so the editor can warn before saving.

type Target = { id: number; companyId: number | null };

export type OwnershipChange =
  | "none"
  | "to_company"
  | "blocked_leave_company"
  | "blocked_two_companies"
  | "blocked_mixed";

// What the server says, in English; matched to know which refusal it was.
const CODES = ["blocked_leave_company", "blocked_two_companies", "blocked_mixed"] as const;

/** The same refusals in the app's language. */
export const OWNERSHIP_MESSAGES = {
  get blocked_leave_company() {
    return t("companyItemStays");
  },
  get blocked_two_companies() {
    return t("anItemCanBelongTo");
  },
  get blocked_mixed() {
    return t("companyItemOnlyThere");
  },
};

/** Is this server error one of the ownership refusals (so "Copy to my personal vault" helps)? */
export const ownershipMessage = (error: unknown) => {
  const e = error as { code?: string; response?: { data?: { code?: string } } } | null | undefined;
  const code = e?.response?.data?.code ?? e?.code;
  const change = CODES.find((key) => key === code);
  return change ? OWNERSHIP_MESSAGES[change] : null;
};

export const moveToCompanyText = (company: string) =>
  t("moveToItWillBelong", { company });

/** What choosing these collections does to an item that now belongs to `currentCompanyId` (null = personal). */
export const ownershipChange = (currentCompanyId: number | null, next: Target[]): OwnershipChange => {
  const companies = [...new Set(next.filter((item) => item.companyId).map((item) => item.companyId))];
  const hasPersonal = next.some((item) => !item.companyId);
  // Two companies is checked first, like the server.
  if (companies.length > 1) return "blocked_two_companies";
  if (companies.length && hasPersonal) return "blocked_mixed";
  if (currentCompanyId) {
    if (!companies.length) return "blocked_leave_company";
    return companies[0] === currentCompanyId ? "none" : "blocked_two_companies";
  }
  return companies.length ? "to_company" : "none";
};

/**
 * The create body for a personal copy of an item: no company, no collections,
 * not a work item (it needs its own key copy), and no stored passkeys.
 */
export const personalCopy = (payload: Record<string, unknown>) => {
  const { work: _work, companyId: _company, collectionId: _collection, collection: _c, collections: _cs, ...rest } = payload;
  const { passkeys: _kept, ...content } = (payload.content || {}) as Record<string, unknown>;
  return { ...rest, content, collectionIds: [], work: false };
};
