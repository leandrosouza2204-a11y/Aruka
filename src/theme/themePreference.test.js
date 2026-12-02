import assert from "node:assert/strict";
import test from "node:test";
import { resolveTheme, THEME_STORAGE_KEY } from "./themePreference.js";

test("a missing preference defaults to Dark Premium on professional routes", () => {
  for (const path of [
    "/dashboard", "/agenda", "/alunos", "/financeiro", "/treinos", "/exercicios",
    "/avaliacoes", "/contato-alunos", "/gestao-inteligente", "/planos",
    "/admin/usuarios", "/admin/logs", "/alterar-senha",
  ]) {
    assert.equal(resolveTheme(null, path), "dark", path);
  }
});

test("stored choices retain their value across login and professional routes", () => {
  assert.equal(THEME_STORAGE_KEY, "consultoria-theme");
  for (const preference of ["light", "dark"]) {
    for (const path of ["/login", "/dashboard", "/treinos", "/admin/logs"]) {
      assert.equal(resolveTheme(preference, path), preference, path);
    }
  }
});

test("unknown values fall back to the route default and public and student defaults stay light", () => {
  for (const preference of [null, "", "system", "invalid"]) {
    assert.equal(resolveTheme(preference, "/planos"), "dark");
    for (const path of ["/", "/login", "/termos-de-uso", "/minha-area/inicio", "/financeiro-legado"]) {
      assert.equal(resolveTheme(preference, path), "light", path);
    }
  }
});
