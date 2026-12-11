import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const patch = vi.fn();
const setRequestLanguage = vi.fn();
vi.mock("../configs/axios", () => ({
  default: { patch: (...args: unknown[]) => patch(...args) },
  setRequestLanguage: (...args: unknown[]) => setRequestLanguage(...args),
}));

import dayjs from "../utils/dayjs";
import { applyLanguage, chooseLanguage, startLanguage, syncAccountLanguage } from "./apply";
import i18n from "./index";

const html = { lang: "en" };

beforeEach(() => {
  vi.stubGlobal("document", { documentElement: html });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
  applyLanguage("en");
  patch.mockReset().mockResolvedValue({ data: {} });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("applyLanguage", () => {
  it("switches every part of the app", () => {
    applyLanguage("fr");
    expect(i18n.language).toBe("fr");
    expect(dayjs.locale()).toBe("fr");
    expect(html.lang).toBe("fr");
    expect(setRequestLanguage).toHaveBeenLastCalledWith("fr");

    applyLanguage("en");
    expect([i18n.language, dayjs.locale(), html.lang]).toEqual(["en", "en", "en"]);
    expect(setRequestLanguage).toHaveBeenLastCalledWith("en");
  });
});

describe("syncAccountLanguage", () => {
  it("follows the account without saving anything", async () => {
    await syncAccountLanguage({ locale: "fr" });
    expect(i18n.language).toBe("fr");
    expect(patch).not.toHaveBeenCalled();
  });

  it("saves the current language on an account that has none", async () => {
    applyLanguage("fr");
    await syncAccountLanguage({ locale: null });
    expect(patch).toHaveBeenCalledTimes(1);
    expect(patch).toHaveBeenCalledWith("/api/auth/settings", { locale: "fr" });
  });

  it("saves nothing while French is switched off", async () => {
    vi.stubEnv("DEV", false);
    await syncAccountLanguage({ locale: null });
    await syncAccountLanguage({ locale: "fr" });
    expect(patch).not.toHaveBeenCalled();
    expect(i18n.language).toBe("en");
  });
});

describe("chooseLanguage", () => {
  it("switches even when saving fails, and saves it at the next sign-in check", async () => {
    patch.mockRejectedValueOnce(new Error("offline"));
    await expect(chooseLanguage("fr", true)).resolves.toBeUndefined();
    expect(i18n.language).toBe("fr");

    // The account still says English: the person's choice wins and is saved again.
    await syncAccountLanguage({ locale: "en" });
    expect(i18n.language).toBe("fr");
    expect(patch).toHaveBeenLastCalledWith("/api/auth/settings", { locale: "fr" });
  });

  it("saves nothing when signed out", async () => {
    await chooseLanguage("fr", false);
    expect(i18n.language).toBe("fr");
    expect(patch).not.toHaveBeenCalled();
  });
});

describe("starting from a link that carries the language", () => {
  const replaceState = vi.fn();
  const visit = (search: string) => {
    const stored: Record<string, string> = {};
    vi.stubGlobal("localStorage", { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => (stored[k] = v) });
    vi.stubGlobal("location", { search, pathname: "/auth/register", hash: "#x" });
    vi.stubGlobal("history", { state: null, replaceState });
    vi.stubGlobal("navigator", { language: "en-US" });
    replaceState.mockReset();
    startLanguage();
    return stored;
  };
  it("uses ?lang=, remembers it, and takes only lang out of the address", () => {
    const stored = visit("?lang=fr&plan=team");
    expect(i18n.language).toBe("fr");
    expect(Object.values(stored)).toContain("fr");
    expect(replaceState).toHaveBeenCalledWith(null, "", "/auth/register?plan=team#x");
  });
  it("leaves an address without lang= alone", () => {
    visit("?plan=team");
    expect(i18n.language).toBe("en");
    expect(replaceState).not.toHaveBeenCalled();
  });
  it("still lets an account that saved English win after sign-in", async () => {
    visit("?lang=fr");
    await syncAccountLanguage({ locale: "en" });
    expect(i18n.language).toBe("en");
  });
});
