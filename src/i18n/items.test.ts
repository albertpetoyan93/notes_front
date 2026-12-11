import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { categoryLabel, categoryPlural } from "../utils/noteCategory";
import { changeLabel, fieldLabel } from "./fieldLabel";
import i18n from "./index";

describe("item text in French", () => {
  beforeAll(() => i18n.changeLanguage("fr"));
  afterAll(() => i18n.changeLanguage("en"));

  it("names categories", () => {
    expect(categoryLabel("login")).toBe("Identifiant");
    expect(categoryPlural("card")).toBe("Cartes");
    expect(categoryLabel("db")).toBe("Base de données");
  });

  it("agrees leaked account counts", () => {
    const accounts = (count: number, formatted: string) => i18n.t("items:accounts", { count, formatted });
    expect(accounts(0, "0")).toBe("0 compte");
    expect(accounts(1, "1")).toBe("1 compte");
    expect(accounts(1000000, "1 000 000")).toBe("1 000 000 de comptes");
  });

  it("shows the standard field names in French, and anything else as stored", () => {
    expect(fieldLabel("Password")).toBe("Mot de passe");
    expect(fieldLabel("Username")).toBe("Nom d’utilisateur");
    expect(fieldLabel("Mon champ")).toBe("Mon champ");
    expect(fieldLabel("password")).toBe("password");
    expect(fieldLabel("DB_HOST")).toBe("DB_HOST");
  });

  it("leaves English field names as they are", async () => {
    await i18n.changeLanguage("en");
    expect(fieldLabel("Password")).toBe("Password");
    await i18n.changeLanguage("fr");
  });
});

describe("version history change names", () => {
  it("are stored in English and read in French", async () => {
    await i18n.changeLanguage("fr");
    expect(["Created", "Name", "Tags", "Password", "Mon champ"].map(changeLabel)).toEqual([
      "Création",
      "Nom",
      "Étiquettes",
      "Mot de passe",
      "Mon champ",
    ]);
    await i18n.changeLanguage("en");
    expect(changeLabel("A field")).toBe("A field");
  });
});
