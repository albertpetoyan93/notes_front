import type common from "./locales/en/common.json";
import type activity from "./locales/en/activity.json";
import type emergency from "./locales/en/emergency.json";
import type fields from "./locales/en/fields.json";
import type auth from "./locales/en/auth.json";
import type shell from "./locales/en/shell.json";
import type items from "./locales/en/items.json";
import type secrets from "./locales/en/secrets.json";
import type company from "./locales/en/company.json";
import type settings from "./locales/en/settings.json";
import type billing from "./locales/en/billing.json";

// A mistyped key is a type error. Add each new namespace here.
declare module "i18next" {
  interface CustomTypeOptions {
    defaultNS: "common";
    resources: {
      common: typeof common;
      activity: typeof activity;
      billing: typeof billing;
      settings: typeof settings;
      emergency: typeof emergency;
      company: typeof company;
      secrets: typeof secrets;
      fields: typeof fields;
      items: typeof items;
      shell: typeof shell;
      auth: typeof auth;
    };
  }
}
