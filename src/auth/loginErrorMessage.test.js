import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { loginErrorMessage } from "./loginErrorMessage.js";

test("traduz somente o código estruturado de credenciais inválidas", () => {
  assert.equal(loginErrorMessage({ code: "invalid_credentials", message: "Invalid login credentials" }), "E-mail ou senha incorretos.");
  for (const code of ["over_request_rate_limit", "user_banned", "network_error", "unexpected_failure"]) {
    assert.equal(loginErrorMessage({ code, message: "erro original" }), "erro original");
  }
  assert.equal(loginErrorMessage({ message: "erro original" }), "erro original");
  assert.match(readFileSync(new URL("./Login.jsx", import.meta.url), "utf8"), /setErro\(loginErrorMessage\(error\)\)/);
});
