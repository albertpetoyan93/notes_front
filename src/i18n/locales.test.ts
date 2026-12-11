import { describe, expect, it } from "vitest";
import i18n from "./index";

type Tree = { [key: string]: string | Tree };

const files = import.meta.glob("./locales/*/*.json", { eager: true, import: "default" }) as Record<string, Tree>;

const flatten = (tree: Tree, prefix = ""): [string, string][] =>
  Object.entries(tree).flatMap(([key, value]) =>
    typeof value === "string" ? [[`${prefix}${key}`, value] as [string, string]] : flatten(value, `${prefix}${key}.`)
  );

const byLanguage = (language: string) =>
  Object.fromEntries(
    Object.entries(files)
      .filter(([path]) => path.includes(`/locales/${language}/`))
      .map(([path, tree]) => [path.split("/").pop()!.replace(".json", ""), Object.fromEntries(flatten(tree))])
  ) as Record<string, Record<string, string>>;

const en = byLanguage("en");
const fr = byLanguage("fr");
const PLURAL = /_(zero|one|two|few|many|other)$/;
const base = (key: string) => key.replace(PLURAL, "");
const bases = (entries: Record<string, string>) => [...new Set(Object.keys(entries).map(base))].sort();

/** The {{placeholders}} and <tags> of every plural form of a key. */
const markers = (entries: Record<string, string>, name: string) => {
  const text = Object.entries(entries)
    .filter(([key]) => base(key) === name)
    .map(([, value]) => value)
    .join(" ");
  const found = [...text.matchAll(/\{\{\s*([^},]+)[^}]*\}\}|<\/?([a-zA-Z0-9]+)\s*\/?>/g)];
  return [...new Set(found.map((match) => (match[1] ? `{${match[1].trim()}}` : `<${match[2]}>`)))].sort();
};

describe("translation files", () => {
  it("has the same namespaces in both languages", () => {
    expect(Object.keys(fr).sort()).toEqual(Object.keys(en).sort());
  });

  for (const namespace of Object.keys(en)) {
    describe(namespace, () => {
      const english = en[namespace];
      const french = fr[namespace] || {};

      it("has the same keys", () => {
        expect(bases(french)).toEqual(bases(english));
      });

      it("has every plural form", () => {
        const plurals = [...new Set(Object.keys(english).filter((key) => PLURAL.test(key)).map(base))];
        const missing = plurals.flatMap((name) => [
          ...["one", "other"].filter((form) => !(`${name}_${form}` in english)).map((form) => `en ${name}_${form}`),
          ...["one", "many", "other"].filter((form) => !(`${name}_${form}` in french)).map((form) => `fr ${name}_${form}`),
        ]);
        expect(missing).toEqual([]);
      });

      it("has the same placeholders and tags", () => {
        const different = bases(english).filter(
          (name) => JSON.stringify(markers(english, name)) !== JSON.stringify(markers(french, name))
        );
        expect(different).toEqual([]);
      });

      it("has no empty text", () => {
        const empty = [...Object.entries(english), ...Object.entries(french)].filter(([, value]) => !value);
        expect(empty).toEqual([]);
      });
    });
  }
});

describe("French plurals", () => {
  const items = (count: number) => i18n.t("common:items", { count, lng: "fr" }).replace(/\s/g, " ");

  it("treats 0 and 1 as singular and has a form for millions", () => {
    expect(items(0)).toBe("0 élément");
    expect(items(1)).toBe("1 élément");
    expect(items(2)).toBe("2 éléments");
    expect(items(1000000)).toBe("1000000 d’éléments");
  });
});
