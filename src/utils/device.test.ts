import { afterAll, describe, expect, it } from "vitest";
import i18n from "../i18n";
import { browserAndOs } from "./device";

const chrome = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";

describe("a device's name", () => {
  afterAll(() => i18n.changeLanguage("en"));

  it("reads in the app's language", async () => {
    await i18n.changeLanguage("en");
    expect(browserAndOs(chrome)).toBe("Chrome on Windows");
    await i18n.changeLanguage("fr");
    expect(browserAndOs(chrome)).toBe("Chrome sur Windows");
  });
});
