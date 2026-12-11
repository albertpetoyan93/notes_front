import i18n from "./index";

const WORDS = {
  item: "items",
  account: "accounts",
  code: "codes",
  duplicate: "duplicates",
  login: "logins",
  "new login": "newLogins",
  member: "members",
  "accepted member": "acceptedMembers",
  collection: "collections",
  request: "requests",
  seat: "seats",
  day: "days",
  person: "people",
  note: "notes",
  time: "times",
} as const;

export type CountedWord = keyof typeof WORDS;

/** "1 item", "3 items"; in French "0 élément", "3 éléments". */
export const plural = (count: number, word: CountedWord): string => i18n.t(`common:${WORDS[word]}`, { count });

export const days = (count: number) => plural(count, "day");
