import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("react-router-dom", () => ({ useNavigate: () => () => undefined }));
vi.mock("../store/authStore", () => {
  const store = { setStore: () => undefined };
  const useAuthStore = Object.assign(() => store, { getState: () => store });
  return { useAuthStore };
});
vi.mock("../configs/axios", () => ({
  fetcherGet: vi.fn(),
  // The server's answer is always English.
  fetcherPost: vi.fn(async () => ({ message: "If an account exists for that email, we sent a reset link." })),
}));

import i18n from "../i18n";
import useAuth from "./useAuth";

describe("asking for a reset link", () => {
  afterAll(() => i18n.changeLanguage("en"));
  it("confirms in the app's language, not with the server's English", async () => {
    await i18n.changeLanguage("fr");
    const note = await useAuth().requestPasswordReset("someone@example.com");
    expect(note).toBe(i18n.getFixedT("fr", "auth")("ifAnAccountExistsFor"));
    expect(note).toMatch(/^Si un compte existe/);
  });
});
