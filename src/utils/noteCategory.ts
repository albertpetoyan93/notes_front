import i18n from "../i18n";

// One place for how note categories are named and coloured.
// Colours live in the theme tokens as --cat* and are picked up by the `cat-*` classes.

export const categoryKey = (category: string) =>
  category === "login" ? "password" : category;

const KINDS = ["note", "password", "command", "ssh", "db", "address", "card", "other"] as const;
const isKind = (key: string): key is (typeof KINDS)[number] => (KINDS as readonly string[]).includes(key);

// Sidebar and "New item" order: the most used kinds first.
export const CATEGORY_ORDER = [
  "password",
  "card",
  "address",
  "note",
  "ssh",
  "db",
  "command",
  "other",
] as const;

export const categoryLabel = (category: string) => {
  const key = categoryKey(category);
  return isKind(key) ? i18n.t(`items:category_${key}Label`) : key.charAt(0).toUpperCase() + key.slice(1);
};

export const categoryPlural = (category: string) => {
  const key = categoryKey(category);
  return isKind(key) ? i18n.t(`items:category_${key}Plural`) : categoryLabel(key);
};

export const categoryClass = (category: string) => `cat-${categoryKey(category)}`;
