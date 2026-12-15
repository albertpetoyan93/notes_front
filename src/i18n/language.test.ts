import { afterEach, describe, expect, it, vi } from "vitest";
import { languageFromLink, resolveLanguage, storedLanguage, storeLanguage } from "./language";

afterEach(() => vi.unstubAllGlobals());

describe("resolveLanguage", () => {
  it("prefers the account, then this browser's choice, then the browser", () => {
    expect(resolveLanguage({ account: "fr", stored: "en", browser: "en-US" })).toBe("fr");
    expect(resolveLanguage({ account: null, stored: "fr", browser: "en-US" })).toBe("fr");
    expect(resolveLanguage({ browser: "fr-CA" })).toBe("fr");
    expect(resolveLanguage({ browser: "de-DE" })).toBe("en");
  });

  it("skips values it can't use", () => {
    expect(resolveLanguage({ account: "de", stored: "??", browser: "fr" })).toBe("fr");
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
    expect(resolveLanguage({ link: "fr", stored: "en", browser: "en-US" })).toBe("fr");
    expect(resolveLanguage({ link: "xx", stored: "en", browser: "fr" })).toBe("en");
  });
  it("is read from lang= only", () => {
    expect(languageFromLink("?lang=fr")).toBe("fr");
    expect(languageFromLink("?a=1&lang=EN")).toBe("en");
    expect(languageFromLink("?lang=de")).toBeNull();
    expect(languageFromLink("")).toBeNull();
  });
});
