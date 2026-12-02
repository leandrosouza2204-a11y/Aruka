import assert from "node:assert/strict";
import test from "node:test";
import { migrateProfessionalTheme, resolveTheme, THEME_MIGRATION_KEY, THEME_STORAGE_KEY } from "./themePreference.js";

function storageWith(entries) {
  const values = new Map(entries);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    values,
  };
}

test("legacy values migrate once and preserve subsequent manual choices and session data", () => {
  for (const legacy of [null, "light", "dark", "invalid"]) {
    const storage = storageWith([["session", "synthetic-session"]]);
    if (legacy !== null) storage.setItem(THEME_STORAGE_KEY, legacy);
    assert.equal(migrateProfessionalTheme(storage), "dark");
    assert.equal(storage.getItem(THEME_MIGRATION_KEY), "1");
    assert.equal(storage.getItem("session"), "synthetic-session");
    for (const choice of ["light", "dark", "light"]) {
      storage.setItem(THEME_STORAGE_KEY, choice);
      assert.equal(migrateProfessionalTheme(storage), choice);
      assert.equal(resolveTheme(migrateProfessionalTheme(storage), "/dashboard"), choice);
    }
    assert.equal(storage.getItem("session"), "synthetic-session");
  }
});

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
