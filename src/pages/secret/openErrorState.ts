/** What opening a secret link failed on. The server's codes, never its wording. */
export const openErrorState = (error: { code?: string; message?: string } | null | undefined) => {
  switch (error?.code) {
    case "secret_wrong_passphrase":
      return "wrong_passphrase";
    case "secret_gone":
      return "gone";
    case "secret_destroyed":
      return "destroyed";
    default:
      return "damaged";
  }
};
