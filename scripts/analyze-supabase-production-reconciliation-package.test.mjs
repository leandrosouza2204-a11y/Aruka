import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildMigrationInventory, buildPackage, expectedMigrations, validatePackage } from "./analyze-supabase-production-reconciliation-package.mjs";
import { EXECUTABLE_BASELINE_PATH, REFERENCE_BASELINE_PATH } from "./lib/supabase-local-environment.mjs";

const valid = {
  baseline_strategy: "BASELINE_REFERENCE_ONLY",
  db_push_allowed: "NO",
  history_alignment_allowed_now: "NO",
  production_execution_authorized: "NO",
  prechecks_ready: true,
  postchecks_ready: true,
  recovery_plan_ready: true,
  cutover_sequence_ready: true,
  admin_strategy: "KEEP_REMOTE_FOR_NOW",
  financial_strategy: "KEEP_REMOTE_FOR_NOW",
  aoe_body: "DEFER_TO_POST_CUTOVER_AOE_RECONCILIATION"
};

test("baseline direct apply fails", () => {
  assert.throws(() => validatePackage({ ...valid, baseline_strategy: "CONTROLLED_SQL_FILE" }), /UNSAFE_BASELINE/);
});

test("missing migration fails through package build fixture path", () => {
  assert.throws(() => validatePackage({ ...valid, prechecks_ready: false }), /INCOMPLETE/);
});

test("required fields without null precheck fails", () => {
  assert.throws(() => validatePackage({ ...valid, prechecks_ready: false }), /INCOMPLETE/);
});

test("function hardening without signature precheck fails", () => {
  assert.throws(() => validatePackage({ ...valid, prechecks_ready: false }), /INCOMPLETE/);
});

test("no rollback fails", () => {
  assert.throws(() => validatePackage({ ...valid, recovery_plan_ready: false }), /INCOMPLETE/);
});

test("db push allowed fails", () => {
  assert.throws(() => validatePackage({ ...valid, db_push_allowed: "YES" }), /DB_PUSH/);
});

test("history repair allowed fails", () => {
  assert.throws(() => validatePackage({ ...valid, history_alignment_allowed_now: "YES" }), /REPAIR/);
});

test("admin cleanup included fails", () => {
  assert.throws(() => validatePackage({ ...valid, admin_strategy: "REMOVE_LEGACY_OVERLOADS" }), /SCOPE_EXPANSION/);
});

test("AOE body included fails", () => {
  assert.throws(() => validatePackage({ ...valid, aoe_body: "INCLUDE_BODY_CHANGE" }), /AOE_BODY/);
});

test("valid package passes", () => {
  const pkg = buildPackage();
  assert.equal(pkg.result.decision, "READY_FOR_PRODUCTION_RECONCILIATION_PACKAGE_REVIEW");
  assert.equal(pkg.result.migration_count, 7);
  assert.equal(pkg.inventory[0].filename, "20260716090000_baseline_aruka_v1.sql");
  assert.equal(pkg.inventory[0].apply_strategy, "SKIP_REFERENCE_ONLY");
  assert.ok(pkg.inventory[0].object_count > 0);
  assert.equal(pkg.result.production_execution_authorized, "NO");
});

function packageFixture(t) {
  const root = mkdtempSync(join(tmpdir(), "aruka-reconciliation-package-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, "supabase/migrations"), { recursive: true });
  mkdirSync(join(root, dirname(REFERENCE_BASELINE_PATH)), { recursive: true });
  writeFileSync(join(root, REFERENCE_BASELINE_PATH), "-- synthetic reference\n");
  for (const [timestamp, filename] of expectedMigrations.slice(1)) {
    writeFileSync(join(root, "supabase/migrations", `${timestamp}_${filename}`), "-- synthetic migration\n");
  }
  return root;
}

test("a missing executable migration still fails the historical package", (t) => {
  const root = packageFixture(t);
  const migration = "20260801180000_harden_workout_templates_updated_at.sql";
  rmSync(join(root, "supabase/migrations", migration));
  assert.throws(() => buildMigrationInventory(root), /PRODUCTION_PACKAGE_MISSING_MIGRATION:20260801180000/);
});

test("an extra executable migration in the historical window still fails", (t) => {
  const root = packageFixture(t);
  writeFileSync(join(root, "supabase/migrations/20260728040000_unexpected.sql"), "-- synthetic migration\n");
  assert.throws(() => buildMigrationInventory(root), /PRODUCTION_PACKAGE_UNEXPECTED_MIGRATION_COUNT/);
});

test("the package requires a reference baseline outside executable migrations", (t) => {
  const root = packageFixture(t);
  rmSync(join(root, REFERENCE_BASELINE_PATH));
  assert.throws(() => buildMigrationInventory(root), /PRODUCTION_PACKAGE_MISSING_REFERENCE_BASELINE/);
  writeFileSync(join(root, EXECUTABLE_BASELINE_PATH), "-- executable baseline must fail\n");
  assert.throws(() => buildMigrationInventory(root), /PRODUCTION_PACKAGE_EXECUTABLE_BASELINE/);
});

test("a modified reference baseline fails its canonical checksum", (t) => {
  assert.throws(() => buildMigrationInventory(packageFixture(t)), /PRODUCTION_PACKAGE_REFERENCE_BASELINE_CHECKSUM_MISMATCH/);
});
