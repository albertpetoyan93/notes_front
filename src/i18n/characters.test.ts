import { describe, expect, it } from "vitest";

const files = import.meta.glob("./locales/*/*.json", { eager: true, import: "default" }) as Record<string, Record<string, string>>;
const entries = Object.entries(files).flatMap(([file, values]) =>
  Object.entries(values).map(([key, value]) => ({ where: `${file} ${key}`, value }))
);

describe("translation text", () => {
  it("holds no invisible control characters", () => {
    // eslint-disable-next-line no-control-regex
    const bad = entries.filter((entry) => /[\u0000-\u0008\u000b-\u001f]/.test(entry.value)).map((entry) => entry.where);
    expect(bad).toEqual([]);
  });

  it("closes every « it opens", () => {
    const bad = entries.filter((entry) => entry.value.split("«").length !== entry.value.split("»").length).map((entry) => entry.where);
    expect(bad).toEqual([]);
  });

  it("follows French punctuation: no plain space before : ; ? ! », typographic apostrophes", () => {
    const french = entries.filter((entry) => entry.where.includes("/fr/"));
    const bad = french.filter((entry) => / [:;?!»]|« |[a-zà-ÿ]'[a-zà-ÿ]/i.test(entry.value)).map((entry) => `${entry.where}: ${entry.value}`);
    expect(bad).toEqual([]);
  });
});
