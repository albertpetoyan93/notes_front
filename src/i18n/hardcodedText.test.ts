import { describe, expect, it } from "vitest";
import { findHardcodedText } from "./findHardcodedText";

const found = (source: string, file = "x.tsx") => findHardcodedText(file, source).map((item) => item.text);

describe("findHardcodedText", () => {
  it("reports text a person would read", () => {
    expect(found("const a = <p>Create account</p>;")).toEqual(["Create account"]);
    expect(found('const a = <Input placeholder="Email" />;')).toEqual(["Email"]);
    expect(found('message.error(e?.message || "Could not save");')).toEqual(["Could not save"]);
    expect(found("const x = `Expires ${d}`;")).toEqual(["Expires ${}"]);
    expect(found('const a = <Button>{busy ? "Saving" : "Save"}</Button>;')).toEqual(["Saving", "Save"]);
    expect(found('const o = { label: "Notes" };', "x.ts")).toEqual(["Notes"]);
    expect(found('const o = { hint: "Create" };', "x.ts")).toEqual(["Create"]);
    expect(found('const word = remove ? "Delete" : "Remove";', "x.ts")).toEqual(["Delete", "Remove"]);
    expect(found('act("id", run, "Declined");', "x.ts")).toEqual(["Declined"]);
  });

  it("reports sentences however they start", () => {
    expect(found('const a = "Done. They were told.";', "x.ts")).toEqual(["Done. They were told."]);
    expect(found('const a = ["Sign-in expired", "One-time code"];', "x.ts")).toEqual(["Sign-in expired", "One-time code"]);
    expect(found("list.push(`${n} of them are shared`);", "x.ts")).toEqual(["${} of them are shared"]);
    expect(found('const a = `"${name}" is shared with them`;', "x.ts")).toEqual(['"${}" is shared with them']);
    expect(found("const a = `${who} · payment failed`;", "x.ts")).toEqual(["${} · payment failed"]);
    expect(found("const a = `${browser} on ${os}`;", "x.ts")).toEqual(["${} on ${}"]);
  });

  it("does not mistake values for sentences", () => {
    expect(found('const a = ["username webauthn", "web site", "2keevo secret link", "use client"];', "x.ts")).toEqual([]);
    expect(found('const a = "0 1px 2px rgba(24, 25, 47, 0.06)";', "x.ts")).toEqual([]);
    expect(found("const a = <div className={`row ${on ? 'is on' : ''}`} />;")).toEqual([]);
  });

  it("leaves code alone", () => {
    expect(found('const a = <p>{t("save")}</p>;')).toEqual([]);
    expect(found('const a = <div className="Auth panel" />;')).toEqual([]);
    expect(found('console.warn("Session refresh refused");', "x.ts")).toEqual([]);
    expect(found('const k = "protectedUserKey";', "x.ts")).toEqual([]);
    expect(found('if (event.key === "Enter") go("Escape" as const);', "x.ts")).toEqual([]);
    expect(found('type A = "Wrong thing";', "x.ts")).toEqual([]);
    expect(found('// i18n-ignore: sent to the server\nconst a = "Wrong thing";', "x.ts")).toEqual([]);
    expect(found('const a = <Segmented value={mode === "On" ? 1 : 2} />;')).toEqual([]);
  });
});

const sources = import.meta.glob(["../**/*.{ts,tsx}", "!../**/*.test.ts", "!../**/*.d.ts"], {
  eager: true,
  query: "?raw",
  import: "default",
}) as Record<string, string>;

/** Not shown to customers, or not text. */
const EXCLUDED = [
  "i18n/",
  "crypto/",
  "pages/admin/",
  "static/",
  "mock/",
  // A table of other companies' brand names.
  "components/platformIcon/",
];

/** Nothing imports these; translate one if it comes back into use. */
const UNUSED: string[] = [
  "utils/renderLocationTree.tsx",
  "utils/renderMenuTree.tsx",
  "components/charts/BarChart/BarChart.tsx",
  "components/actionButton/ActionButtons.tsx",
  "components/charts/MapChart/MapChart.tsx",
  "components/charts/MapChart/WorldMapChart.tsx",
  "components/charts/PieChart/PieChart.tsx",
  "components/filterSlider/FilterSlider.tsx",
  "components/reactQuill/ReactQuill.tsx",
  "components/select/CountryRegionCitySelect.tsx",
  "components/table/tableHeader.tsx/TableHeader.tsx",
  "constants/educationLevel.ts",
  "constants/statuses.tsx",
  "contexts/UserAuthorizationContext.tsx",
  "pages/login/LoginForm.tsx",
  "pages/notes/CollectionsDrawer.tsx",
  "pages/register/RegisterForm.tsx",
  "types/note.types.ts",
  "utils/columnProps.tsx",
  "utils/renderCountryTree.tsx",
  "utils/renderCountryTree2.tsx",
];

const files = Object.entries(sources)
  .map(([path, source]) => [path.startsWith("./") ? `i18n/${path.slice(2)}` : path.replace(/^\.\.\//, ""), source])
  .filter(([path]) => !EXCLUDED.some((prefix) => path.startsWith(prefix)));

const report = (path: string, source: string) =>
  findHardcodedText(path, source).map((item) => `${path}:${item.line} "${item.text}"`);

describe("hard-coded text", () => {
  it("has none in any screen people see", () => {
    const problems = files
      .filter(([path]) => !UNUSED.includes(path))
      .flatMap(([path, source]) => report(path, source));
    expect(problems).toEqual([]);
  });
});
