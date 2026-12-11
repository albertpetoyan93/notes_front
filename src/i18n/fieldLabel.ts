import i18n from "./index";

// The field names new items start with. They are stored in English inside the
// encrypted item and the app and extension match on them, so they are only
// translated on screen.
const STANDARD = {
  // i18n-ignore: stored field names
  Platform: "platform", Username: "username", Email: "email", Password: "password", "Key/Pass": "keyPass",
  // i18n-ignore: stored field names
  URL: "url", Command: "command", Host: "host", Port: "port", "SSH Key Path": "sshKeyPath",
  // i18n-ignore: stored field names
  "Connection String": "connectionString", "Full name": "fullName", Organization: "organization",
  // i18n-ignore: stored field names
  Phone: "phone", Address: "address", "Address 2": "address2", City: "city", State: "state",
  // i18n-ignore: stored field names
  "Postal code": "postalCode", Country: "country", Cardholder: "cardholder", Brand: "brand",
  // i18n-ignore: stored field names
  Currency: "currency", Number: "number", Expires: "expires", "Authenticator key": "authenticatorKey",
  // i18n-ignore: stored field names
  "Recovery codes": "recoveryCodes",
  // i18n-ignore: stored field names
  "One-time code": "oneTimeCode",
} as const;

export const fieldLabel = (stored: string): string => {
  const key = Object.prototype.hasOwnProperty.call(STANDARD, stored) ? STANDARD[stored as keyof typeof STANDARD] : null;
  return key ? i18n.t(`fields:${key}`) : stored;
};

// What version history records as changed, stored in English (crypto/items.ts).
const CHANGES = {
  // i18n-ignore: stored change names
  Created: "created", Name: "name", Category: "category", Tags: "tags", Notes: "notes", "A field": "aField",
} as const;

export const changeLabel = (stored: string): string => {
  const key = Object.prototype.hasOwnProperty.call(CHANGES, stored) ? CHANGES[stored as keyof typeof CHANGES] : null;
  return key ? i18n.t(`fields:${key}`) : fieldLabel(stored);
};
