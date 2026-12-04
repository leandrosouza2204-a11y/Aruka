export function loginErrorMessage(error) {
  return error?.code === "invalid_credentials"
    ? "E-mail ou senha incorretos."
    : error?.message;
}
