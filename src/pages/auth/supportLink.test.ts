import { describe, expect, it } from "vitest";
import { isLinkGone } from "./supportLink";

describe("a support link the server says is gone", () => {
  it("is recognised by the server's code, not by its words (which the server may translate)", () => {
    expect(isLinkGone({ code: "link_gone", message: "Ce lien a expiré" })).toBe(true);
    expect(isLinkGone({ message: "This link has expired or was already used. Contact support for a new one." })).toBe(false);
    expect(isLinkGone(undefined)).toBe(false);
  });
});
