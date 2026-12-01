import assert from "node:assert/strict";
import test from "node:test";
import { navigationItemIsActive, visibleNavigationGroups } from "./professionalNavigation.js";

test("professional navigation keeps desktop and mobile groups in the requested order", () => {
  const groups = visibleNavigationGroups({ professional: true, admin: true });
  assert.deepEqual(groups.map(group => group.items.map(item => item.label)), [
    ["Início", "Agenda", "Alunos", "Financeiro"],
    ["Treinos", "Exercícios", "Avaliações", "Contato com alunos"],
    ["Gestão Inteligente", "Planos", "Administração", "Logs"],
    ["Alterar senha"],
  ]);
});

test("restricted links remain hidden and nested routes retain their active item", () => {
  const paths = visibleNavigationGroups({ professional: false, admin: false }).flatMap(group => group.items.map(item => item.to));
  assert.ok(!paths.includes("/agenda"));
  assert.ok(!paths.includes("/admin/logs"));
  assert.ok(!paths.includes("/contato-alunos"));
  assert.ok(navigationItemIsActive("/treinos/123", "/treinos"));
  assert.ok(!navigationItemIsActive("/treinos-outros", "/treinos"));
});
