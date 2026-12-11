import { afterAll, describe, expect, it } from "vitest";
import i18n from "../../../i18n";
import { fileSize } from "../../../utils/fileSize";
import { joinNames, money, perPeriod, planLabel, taxNote } from "./format";

const flat = (text: string) => text.replace(/\s/g, " ");

describe("billing text follows the app's language", () => {
  afterAll(() => i18n.changeLanguage("en"));

  it("keeps the English output unchanged", async () => {
    await i18n.changeLanguage("en");
    expect(money(349, "eur")).toBe("€3.49");
    expect(money(3000, "usd")).toBe("$30");
    expect(perPeriod(250, "year", "usd")).toBe("$30 a year");
    expect(perPeriod(349, "month", "eur")).toBe("€3.49 a month");
    expect(taxNote("eur")).toBe("Prices include VAT.");
    expect(taxNote("usd")).toBe("Tax is added at checkout where it applies.");
    expect(joinNames([])).toBe("your company");
    expect(joinNames(["A", "B"])).toBe("A and B");
    expect(joinNames(["A", "B", "C"])).toBe("A, B, and C");
    expect(planLabel("team", "Team")).toBe("Team");
    expect(planLabel("free", "Free")).toBe("Free");
    expect(fileSize(3.4 * 1024 * 1024)).toBe("3.4 MB");
    expect(fileSize(2048)).toBe("2 KB");
  });

  it("writes prices and lists the French way", async () => {
    await i18n.changeLanguage("fr");
    expect(flat(money(349, "eur"))).toBe("3,49 €");
    expect(flat(money(3000, "usd"))).toBe("30 $");
    expect(flat(perPeriod(250, "year", "usd"))).toBe("30 $ par an");
    expect(flat(perPeriod(349, "month", "eur"))).toBe("3,49 € par mois");
    expect(taxNote("eur")).toBe("Les prix incluent la TVA.");
    expect(joinNames([])).toBe("votre entreprise");
    expect(joinNames(["A", "B"])).toBe("A et B");
    expect(joinNames(["A", "B", "C"])).toBe("A, B et C");
    // The server names plans in English; the screen names them in the app's language.
    expect(planLabel("team", "Team")).toBe("Équipe");
    expect(planLabel("free", "Free")).toBe("Gratuit");
    expect(planLabel("premium", "Premium")).toBe("Premium");
    expect(planLabel("something-new", "Gold")).toBe("Gold");
    expect(flat(fileSize(3.4 * 1024 * 1024))).toBe("3,4 Mo");
    expect(flat(fileSize(2048))).toBe("2 Ko");
  });
});
