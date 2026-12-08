import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { visibleNavigationGroups } from "../src/components/professionalNavigation.js";

const migration = read("supabase/migrations/20261021001403_professional_agenda.sql");
const grantMigration = read("supabase/migrations/20261021153551_agenda_least_privilege_grants.sql");
const evolution = read("supabase/migrations/20261206151840_agenda_professional_evolution.sql");
const app = read("src/App.jsx");
const sidebar = read("src/components/Sidebar.jsx");
const mobileNav = read("src/components/MobileBottomNavigation.jsx");
const service = read("src/services/agendaService.js");
const page = read("src/features/agenda/components/AgendaPage.jsx");
const form = read("src/features/agenda/components/AgendaFormModal.jsx");
const css = read("src/index.css");

for (const table of ["agenda_series", "agenda_compromissos", "agenda_participantes", "agenda_excecoes"]) {
  assert.match(migration, new RegExp(`create table public\\.${table}`), `${table} must be versioned`);
  assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`), `${table} must enable RLS`);
  assert.match(migration, new RegExp(`grant select, insert, update, delete on table public\\.${table} to authenticated`), `${table} must opt into Data API access explicitly`);
  assert.match(migration, new RegExp(`revoke all on table public\\.${table} from anon`), `${table} must reject anon`);
  assert.match(
    grantMigration,
    new RegExp(`revoke truncate, references, trigger on table public\\.${table} from authenticated`),
    `${table} must deny privileges that bypass or alter the RLS boundary`,
  );
}

assert.match(migration, /exclude using gist[\s\S]*tstzrange\(inicio, fim, '\[\)'\)/, "database must prevent overlaps atomically");
assert.match(migration, /limite_ocorrencias between 1 and 366/, "series must have a hard occurrence limit");
assert.match(migration, /v_termina_em > v_data_inicial \+ 730/, "series must have a hard date horizon");
assert.match(migration, /AGENDA_STUDENT_OWNER_MISMATCH/, "student ownership must be server validated");
assert.match(migration, /security invoker/g, "agenda functions must retain caller RLS");
assert.doesNotMatch(migration, /security definer/i, "agenda must not add privileged functions");

assert.match(migration, /create or replace function public\.agenda_criar_compromisso/);
assert.match(service, /rpc\("agenda_criar_compromisso"/);
for (const rpc of ["agenda_atualizar_compromisso", "agenda_atualizar_status", "agenda_cancelar_compromisso"]) {
  assert.match(evolution, new RegExp(`revoke all on function public\\.${rpc}\\([^\\n]+\\) from public, anon, authenticated`));
  assert.doesNotMatch(service, new RegExp(`"${rpc}"`), `${rpc} must not be used by the client service`);
}
for (const rpc of ["agenda_transicionar_status", "agenda_previa_serie", "agenda_cancelar_serie_protegida", "agenda_historico_aluno"]) {
  assert.match(evolution, new RegExp(`grant execute on function public\\.${rpc}\\([^\\n]+\\) to authenticated`));
  assert.match(service, new RegExp(`rpc\\("${rpc}"`));
}
for (const rpc of ["agenda_editar_ocorrencia", "agenda_editar_serie_protegida"]) {
  assert.match(evolution, new RegExp(`grant execute on function public\\.${rpc}\\([^\\n]+\\) to authenticated`));
}
assert.match(service, /rpc\(scope === "serie" \? "agenda_editar_serie_protegida" : "agenda_editar_ocorrencia"/);
assert.match(evolution, /revoke insert, update, delete, truncate, references, trigger on public\.agenda_series, public\.agenda_compromissos, public\.agenda_participantes, public\.agenda_excecoes from public, anon, authenticated/);

assert.match(app, /path="\/agenda"[\s\S]*?<ProfessionalRoute>[\s\S]*?<Agenda \/>/, "agenda route must require professional access");
const professionalGroups = visibleNavigationGroups({ professional: true, admin: false });
const desktopAgenda = professionalGroups.flatMap(group => group.items).filter(item => item.to === "/agenda");
assert.deepEqual(desktopAgenda.map(item => item.label), ["Agenda"], "desktop sidebar must expose Agenda once");
assert.match(sidebar, /visibleNavigationGroups\([^)]+\)\.map\(group[\s\S]*?group\.items\.map[\s\S]*?<MenuLink key=\{to\} to=\{to\}[^\n]*label=\{label\}/, "sidebar must render the shared professional navigation");
assert.deepEqual(
  professionalGroups[0].items.map(item => item.to),
  ["/dashboard", "/agenda", "/alunos", "/financeiro"],
  "Agenda must be one of the four primary mobile links beside Mais",
);
assert.ok(professionalGroups.slice(1).every(group => group.items.every(item => item.to !== "/agenda")), "Mais must not duplicate Agenda");
const mobileBar = mobileNav.match(/className="mobile-bottom-nav">([\s\S]*?)<\/nav>/)?.[1] ?? "";
assert.match(mobileBar, /visibleNavigationGroups\([^)]+\)\[0\]\.items\.map[\s\S]*?<BottomLink key=\{to\}[^\n]*to=\{to\}/, "the mobile bar must render the primary links");
assert.match(mobileBar, /<span>Mais<\/span>/, "Mais must remain available in the mobile bar");
assert.match(mobileNav, /className="mobile-more-list">[\s\S]*?visibleNavigationGroups\([^)]+\)\.slice\(1\)\.map/, "Mais must use the remaining navigation groups");
assert.ok(
  visibleNavigationGroups({ professional: false, admin: false }).every(group => group.items.every(item => item.to !== "/agenda")),
  "the Agenda link must stay hidden without professional access",
);
assert.match(page, /\['dia', 'Dia'\],[\s\S]*\['semana', 'Semana'\],[\s\S]*\['mes', 'Mês'\]/, "day/week/month views must be available");
assert.match(form, /Somente esta ocorrência/);
assert.match(form, /Esta e as próximas da série/);
assert.match(css, /height: 100dvh/);
assert.match(css, /env\(safe-area-inset-bottom/);
assert.match(css, /@media \(max-width: 359px\)/);

for (const contract of ["buscarCompromissosDoDia", "buscarProximosAtendimentos", "buscarResumoAgenda"]) {
  assert.match(service, new RegExp(`export async function ${contract}`), `${contract} prepares Mission 3`);
}

console.log("CYCLE_2_PROFESSIONAL_AGENDA_STATIC=PASS");

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}
