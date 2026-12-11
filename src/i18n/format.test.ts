import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { formatDate, formatLocale, formatNumber } from "./format";
import i18n from "./index";

const long = { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" } as const;

describe("formatting follows the app's language, not the browser's", () => {
  beforeAll(() => vi.stubGlobal("navigator", { language: "de-DE" }));
  afterAll(async () => {
    vi.unstubAllGlobals();
    await i18n.changeLanguage("en");
  });

  it("formats dates and numbers in both languages without reloading", async () => {
    await i18n.changeLanguage("en");
    expect(formatDate("2026-12-08T12:00:00Z", long)).toBe("8 December 2026");
    expect(formatNumber(1000000)).toBe("1,000,000");
    await i18n.changeLanguage("fr");
    expect(formatDate("2026-12-08T12:00:00Z", long)).toBe("8 décembre 2026");
    expect(formatNumber(1000000).replace(/\s/g, " ")).toBe("1 000 000");
  });

  it("keeps the browser's own variant of the language", async () => {
    vi.stubGlobal("navigator", { language: "en-US" });
    await i18n.changeLanguage("en");
    expect(formatLocale()).toBe("en-US");
  });
});
