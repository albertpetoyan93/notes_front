import { afterEach, describe, expect, it, vi } from "vitest";
import { frenchEnabled, languageFromLink, resolveLanguage, storedLanguage, storeLanguage } from "./language";

afterEach(() => vi.unstubAllGlobals());

describe("resolveLanguage", () => {
  it("prefers the account, then this browser's choice, then the browser", () => {
    expect(resolveLanguage({ account: "fr", stored: "en", browser: "en-US", french: true })).toBe("fr");
    expect(resolveLanguage({ account: null, stored: "fr", browser: "en-US", french: true })).toBe("fr");
    expect(resolveLanguage({ browser: "fr-CA", french: true })).toBe("fr");
    expect(resolveLanguage({ browser: "de-DE", french: true })).toBe("en");
  });

  it("skips values it can't use", () => {
    expect(resolveLanguage({ account: "de", stored: "??", browser: "fr", french: true })).toBe("fr");
  });

  it("is always English while French is switched off", () => {
    expect(resolveLanguage({ account: "fr", stored: "fr", browser: "fr-FR", french: false })).toBe("en");
  });
});

describe("frenchEnabled", () => {
  it("needs the flag in a production build", () => {
    expect(frenchEnabled({ DEV: false })).toBe(false);
    expect(frenchEnabled({ DEV: false, VITE_FRENCH_ENABLED: "true" })).toBe(true);
    expect(frenchEnabled({ DEV: true })).toBe(true);
  });
});

describe("blocked storage", () => {
  it("never throws", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked });
    expect(storedLanguage()).toBeNull();
    expect(() => storeLanguage("fr")).not.toThrow();
  });
});

describe("a language from a link", () => {
  it("beats this browser's stored choice and its language", () => {
    expect(resolveLanguage({ link: "fr", stored: "en", browser: "en-US", french: true })).toBe("fr");
    expect(resolveLanguage({ link: "xx", stored: "en", browser: "fr", french: true })).toBe("en");
    expect(resolveLanguage({ link: "fr", french: false })).toBe("en");
  });
  it("is read from lang= only", () => {
    expect(languageFromLink("?lang=fr")).toBe("fr");
    expect(languageFromLink("?a=1&lang=EN")).toBe("en");
    expect(languageFromLink("?lang=de")).toBeNull();
    expect(languageFromLink("")).toBeNull();
  });
});
