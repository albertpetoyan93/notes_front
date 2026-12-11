import { afterAll, describe, expect, it } from "vitest";
import i18n from "../../i18n";
import { permissionShort } from "./permissionText";

describe("the short permission shown next to a person or group", () => {
  afterAll(() => i18n.changeLanguage("en"));

  it("says what the person can do in English", async () => {
    await i18n.changeLanguage("en");
    expect(permissionShort("edit")).toBe("can edit");
    expect(permissionShort("view")).toBe("can view");
  });

  it("is French in French, like the share dialog's choice", async () => {
    await i18n.changeLanguage("fr");
    expect(permissionShort("edit")).toBe("modification");
    expect(permissionShort("view")).toBe("lecture");
  });
});
