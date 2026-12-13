import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync, cpSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { tmpdir } from "node:os";

export const SUPABASE_CLI_VERSION = "2.109.1";
export const REFERENCE_BASELINE_PATH = "supabase/reference-baselines/20260716090000_baseline_aruka_v1.sql";
export const EXECUTABLE_BASELINE_PATH = "supabase/migrations/20260716090000_baseline_aruka_v1.sql";
export const REFERENCE_BASELINE_SHA256 = "67B35BF73A2C9662DA02C3E88D404B5018E4B1E982DB8F24A23E91AA4B1DCC5B";
export const EXPECTED_EXECUTABLE_MIGRATIONS = [
  "supabase/migrations/20260728030000_workout_delivery_integration_v1.sql",
  "supabase/migrations/20260730090000_student_identity_contract.sql",
  "supabase/migrations/20260731190000_reconcile_security_policies_and_grants.sql",
  "supabase/migrations/20260801143335_reconcile_alunos_required_fields.sql",
  "supabase/migrations/20260801173000_revoke_aoe_idempotency_anon_execute.sql",
  "supabase/migrations/20260801180000_harden_workout_templates_updated_at.sql",
  "supabase/migrations/20260811090000_student_tenure_contract_model.sql",
  "supabase/migrations/20260815120000_allow_zero_value_contract_renewal.sql",
  "supabase/migrations/20260816120000_preserve_acompanhamento_motivo_on_renewal.sql",
  "supabase/migrations/20260819090000_student_access_lifecycle.sql",
  "supabase/migrations/20260821120000_subscription_lifecycle_policy.sql",
  "supabase/migrations/20260822120000_workout_execution_history_foundation.sql",
  "supabase/migrations/20260824120000_workout_execution_session_local_date.sql",
  "supabase/migrations/20260829120000_student_pending_invite_claim.sql",
  "supabase/migrations/20260829173000_student_pending_invite_claim_permissions.sql",
  "supabase/migrations/20260830203000_pending_student_claim_allows_default_profile.sql",
  "supabase/migrations/20260831090000_fix_pending_student_claim_return.sql",
  "supabase/migrations/20260905120000_exercise_library_media_v1.sql",
  "supabase/migrations/20260906020000_exercise_video_upload_storage_v1.sql",
  "supabase/migrations/20260907090000_workout_exercise_library_integration_v1.sql",
  "supabase/migrations/20260907120000_student_exercise_media_experience_v1.sql",
  "supabase/migrations/20260907150000_exercise_official_catalog_v1.sql",
  "supabase/migrations/20260908110000_smart_management_foundation.sql",
  "supabase/migrations/20260908120000_smart_management_locations_transfers.sql",
  "supabase/migrations/20260909110000_smart_management_services_pricing_v1.sql",
  "supabase/migrations/20260914130000_cycle12_execution_tracking_and_safety.sql",
  "supabase/migrations/20260914131000_cycle12_execution_commands.sql",
  "supabase/migrations/20260914132000_cycle12_completion_and_grants.sql",
  "supabase/migrations/20260914185833_cycle12_canonical_execution_reads.sql",
  "supabase/migrations/20260915014848_cycle12_student_home_v2.sql",
  "supabase/migrations/20260915140229_cycle12_student_training_library_v2.sql",
  "supabase/migrations/20260915201101_cycle12_workout_player_v2.sql",
  "supabase/migrations/20260919120000_cycle12_set_tracking_player_payload.sql",
  "supabase/migrations/20260919231657_cycle12_rest_timer_server_clock.sql",
  "supabase/migrations/20260920104727_cycle12_workout_completion_feedback.sql",
  "supabase/migrations/20260920144904_cycle12_student_evolution_v2.sql",
  "supabase/migrations/20260921010053_cycle12_profile_secondary_flows.sql",
  "supabase/migrations/20260926174027_cycle12_schema_rls_hardening.sql",
  "supabase/migrations/20261003163830_cycle12_controlled_rollout_foundation.sql",
  "supabase/migrations/20261004133801_cycle12_forward_schema_security_reconciliation.sql",
  "supabase/migrations/20261011232512_harden_privileged_function_execution.sql",
  "supabase/migrations/20261021001403_professional_agenda.sql",
  "supabase/migrations/20261021153551_agenda_least_privilege_grants.sql",
  "supabase/migrations/20261109002142_agenda_introduction_confirmation.sql",
  "supabase/migrations/20261130233609_post_release_financial_renewal.sql",
  "supabase/migrations/20261206151840_agenda_professional_evolution.sql",
  "supabase/migrations/20261209130522_smart_notifications_foundation.sql",
  "supabase/migrations/20261209151438_smart_notification_delivery.sql",
  "supabase/migrations/20261209151440_smart_notification_agenda_engine.sql",
  "supabase/migrations/20261209152527_smart_notification_push_worker.sql",
  "supabase/migrations/20261209152957_smart_notification_contract_events.sql",
  "supabase/migrations/20261209153505_smart_notification_checkins.sql",
  "supabase/migrations/20261209154454_smart_notification_automatic_closure.sql",
  "supabase/migrations/20261209154608_smart_notification_contextual_links.sql",
  "supabase/migrations/20261209155301_smart_notification_contract_preferences.sql",
  "supabase/migrations/20261209184619_smart_notification_installment_projection.sql",
  "supabase/migrations/20261212153002_smart_monitoring_schedules.sql",
  "supabase/migrations/20261213151914_smart_monitoring_pause_point_reminders.sql",
];
export const EXPECTED_EPHEMERAL_MIGRATION_HISTORY = [
  EXECUTABLE_BASELINE_PATH,
  ...EXPECTED_EXECUTABLE_MIGRATIONS,
].map((migrationPath) => basename(migrationPath).slice(0, 14));

export function listFiles(root, dir) {
  const absolute = join(root, dir);
  if (!existsSync(absolute)) return [];
  const out = [];
  for (const entry of readdirSync(absolute)) {
    const full = join(absolute, entry);
    const rel = relative(root, full).replaceAll("\\", "/");
    if (statSync(full).isDirectory()) out.push(...listFiles(root, rel));
    else out.push(rel);
  }
  return out.sort();
}

export function sha256CanonicalText(root, file) {
  let bytes = readFileSync(join(root, file));
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) bytes = bytes.subarray(3);
  const text = bytes.toString("utf8").replace(/\r\n?/g, "\n");
  return createHash("sha256").update(Buffer.from(text, "utf8")).digest("hex").toUpperCase();
}

export function validateSupabaseLocalContract(root = process.cwd()) {
  const errors = [];
  if (!existsSync(join(root, REFERENCE_BASELINE_PATH))) errors.push("Reference baseline missing");
  else if (sha256CanonicalText(root, REFERENCE_BASELINE_PATH) !== REFERENCE_BASELINE_SHA256) errors.push("Reference baseline SHA mismatch");
  if (existsSync(join(root, EXECUTABLE_BASELINE_PATH))) errors.push("Reference-only baseline must not be present in executable migrations");
  const executableMigrations = listFiles(root, "supabase/migrations").filter((file) => file.endsWith(".sql"));
  const missing = EXPECTED_EXECUTABLE_MIGRATIONS.filter((file) => !executableMigrations.includes(file));
  const unexpected = executableMigrations.filter((file) => !EXPECTED_EXECUTABLE_MIGRATIONS.includes(file));
  if (missing.length) errors.push(`Expected executable migration missing: ${missing.join(", ")}`);
  if (unexpected.length) errors.push(`Unexpected executable migration found: ${unexpected.join(", ")}`);
  if (executableMigrations.join("\n") !== EXPECTED_EXECUTABLE_MIGRATIONS.join("\n")) errors.push("Executable migration chain mismatch");
  return {
    ok: errors.length === 0,
    errors,
    reference_baseline: REFERENCE_BASELINE_PATH,
    reference_baseline_sha256: existsSync(join(root, REFERENCE_BASELINE_PATH)) ? sha256CanonicalText(root, REFERENCE_BASELINE_PATH) : null,
    executable_migrations: executableMigrations,
    ephemeral_chain: EXPECTED_EPHEMERAL_MIGRATION_HISTORY,
  };
}

export function createEphemeralSupabaseWorkdir(root = process.cwd(), label = "supabase-local") {
  const contract = validateSupabaseLocalContract(root);
  if (!contract.ok) throw new Error(contract.errors.join("; "));

  const tempRoot = join(tmpdir(), `aruka-${label}-${process.pid}-${Date.now()}`);
  const tempSupabase = join(tempRoot, "supabase");
  mkdirSync(join(tempSupabase, "migrations"), { recursive: true });
  mkdirSync(join(tempSupabase, "reference-baselines"), { recursive: true });

  cpSync(join(root, "supabase/config.toml"), join(tempSupabase, "config.toml"));
  if (existsSync(join(root, "supabase/seed.sql"))) cpSync(join(root, "supabase/seed.sql"), join(tempSupabase, "seed.sql"));
  cpSync(join(root, REFERENCE_BASELINE_PATH), join(tempRoot, REFERENCE_BASELINE_PATH));
  cpSync(join(root, REFERENCE_BASELINE_PATH), join(tempRoot, EXECUTABLE_BASELINE_PATH));
  for (const migration of EXPECTED_EXECUTABLE_MIGRATIONS) {
    // The pinned CI CLI treats a leading UTF-8 BOM as part of the first SQL token.
    const bytes = readFileSync(join(root, migration));
    const hasBom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
    writeFileSync(join(tempRoot, migration), hasBom ? bytes.subarray(3) : bytes);
  }

  const cleanup = () => {
    const resolved = join(tempRoot);
    if (!resolved.startsWith(tmpdir())) throw new Error("Refusing to remove temp workdir outside tmpdir");
    rmSync(resolved, { recursive: true, force: true });
  };

  return {
    root: tempRoot,
    supabaseDir: tempSupabase,
    cleanup,
    migration_chain: EXPECTED_EPHEMERAL_MIGRATION_HISTORY,
  };
}

export function validateNoEphemeralResidue(root = process.cwd()) {
  return !existsSync(join(root, EXECUTABLE_BASELINE_PATH));
}
