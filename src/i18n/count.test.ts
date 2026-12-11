import { afterAll, describe, expect, it } from "vitest";
import { plural } from "./count";
import i18n from "./index";

const clean = (text: string) => text.replace(/\s/g, " ");

describe("counted words", () => {
  afterAll(() => i18n.changeLanguage("en"));

  it("keeps the English wording", async () => {
    await i18n.changeLanguage("en");
    expect([plural(0, "item"), plural(1, "item"), plural(2, "new login")]).toEqual(["0 items", "1 item", "2 new logins"]);
    expect(plural(2, "person")).toBe("2 people");
  });

  it("uses French agreement", async () => {
    await i18n.changeLanguage("fr");
    expect([plural(0, "account"), plural(1, "account"), clean(plural(1000000, "account"))]).toEqual([
      "0 compte",
      "1 compte",
      "1000000 de comptes",
    ]);
    expect(plural(3, "new login")).toBe("3 nouveaux identifiants");
  });
});
