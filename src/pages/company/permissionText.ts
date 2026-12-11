import i18n from "../../i18n";

const t = i18n.getFixedT(null, "company");

/** The short permission next to a person or group in a collection's sharing: "can edit" / "modification". */
export const permissionShort = (permission: "view" | "edit") => t(permission === "edit" ? "permissionEdit" : "permissionView");
