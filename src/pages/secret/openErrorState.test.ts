import { describe, expect, it } from "vitest";
import { openErrorState } from "./openErrorState";

describe("openErrorState", () => {
  it("reads the code, never the message", () => {
    expect(openErrorState({ code: "secret_wrong_passphrase" })).toBe("wrong_passphrase");
    expect(openErrorState({ code: "secret_gone", message: "Ce lien ne fonctionne plus." })).toBe("gone");
    expect(openErrorState({ code: "secret_destroyed" })).toBe("destroyed");
    expect(openErrorState({})).toBe("damaged");
    expect(openErrorState({ message: "This link no longer works" })).toBe("damaged");
    expect(openErrorState(undefined)).toBe("damaged");
  });
});
