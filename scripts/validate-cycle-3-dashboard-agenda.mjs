import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = read("src/features/dashboard/components/DashboardPage.jsx");
const component = read("src/features/dashboard/components/DashboardAnalytics.jsx");
const hook = read("src/features/dashboard/hooks/useDashboardAgenda.js");
const agendaHook = read("src/features/agenda/hooks/useAgendaPage.js");
const details = read("src/features/agenda/components/AgendaDetailsModal.jsx");
const service = read("src/services/agendaService.js");
const css = read("src/features/dashboard/components/dashboardAnalytics.css");

assert.match(page, /<DashboardAnalytics\s/);
const headerIndex = component.indexOf('<header className="analytics-header"');
const todayIndex = component.indexOf('label="AGENDA HOJE"');
const weeklyIndex = component.indexOf("<WeeklyAgenda />");
const studentsIndex = component.indexOf('className="analytics-operations"');
assert.ok(headerIndex >= 0 && headerIndex < todayIndex && todayIndex < weeklyIndex && weeklyIndex < studentsIndex, "dashboard header, today's KPI, weekly agenda and operations must appear in order");
assert.match(hook, /buscarPainelAgendaHoje/);
assert.match(hook, /window\.addEventListener\("focus"/);
assert.match(hook, /visibilitychange/);
assert.doesNotMatch(hook, /setInterval|poll/i, "dashboard agenda must not poll");
assert.match(service, /buscarCompromissosDoDia\(dateKey\)/);
assert.match(service, /buscarProximosAtendimentos\(startIso, limit, compromissos\)/);
assert.match(service, /buscarResumoAgenda\(dateKey, compromissos\)/);
assert.match(component, /agenda\.status === "loading"/);
assert.match(component, /agenda\.status === "error"/);
assert.match(component, /state\.status === "loading"/);
assert.match(component, /state\.status === "error"[\s\S]*?Tentar novamente/);
assert.match(component, /Nenhum próximo compromisso nesta semana/);
assert.match(component, /contarCompromissosDoDia\(agenda\.compromissos\)/);
assert.match(component, /\/agenda\?compromisso=/);
assert.match(component, /\/agenda\?novo=/);
assert.match(component, /Ver agenda/);
assert.match(agendaHook, /searchParams\.get\("compromisso"\)/);
assert.match(agendaHook, /searchParams\.get\("novo"\)/);
assert.match(details, /\/alunos\?alunoId=/);
assert.match(css, /\.analytics-agenda/);
assert.match(css, /@media\s*\(max-width:900px\)[\s\S]*?\.analytics-agenda/);

console.log("CYCLE_3_DASHBOARD_AGENDA=PASS");
console.log("DASHBOARD_AGENDA_ISOLATED_FAILURE=PASS");
console.log("AGENDA_DEEP_LINKS=PASS");

function read(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}
