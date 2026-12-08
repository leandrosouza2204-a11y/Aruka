import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import process from "node:process";
import {
  addDays,
  agendaRange,
  eventsByDate,
  formatAgendaPeriod,
  monthGridDateKeys,
  moveAgendaDate,
  localDateTimeToIso,
  startOfWeek,
  validateAgendaForm,
} from "./agendaDate.js";

test("agenda wall time is interpreted in São Paulo regardless of device timezone", () => {
  const moduleUrl = new URL("./agendaDate.js", import.meta.url).href;
  const script = `import { localDateTimeToIso } from ${JSON.stringify(moduleUrl)}; console.log(JSON.stringify([localDateTimeToIso('2026-12-31','23:30'), localDateTimeToIso('2027-01-01','00:00'), localDateTimeToIso('2026-10-19','08:00')]));`;
  for (const tz of ["America/Sao_Paulo", "UTC", "Asia/Tokyo"]) {
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], { env: { ...process.env, TZ: tz }, encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), ["2027-01-01T02:30:00.000Z", "2027-01-01T03:00:00.000Z", "2026-10-19T11:00:00.000Z"]);
  }
  assert.throws(() => localDateTimeToIso("2026-02-30", "08:00"), /Data inválida/);
  assert.throws(() => localDateTimeToIso("2026-01-01", "25:00"), /Horário inválido/);
});

test("agenda ranges keep day, Monday-first week and calendar month boundaries", () => {
  assert.deepEqual(agendaRange("2026-10-21", "dia"), { startKey: "2026-10-21", endKey: "2026-10-22" });
  assert.equal(startOfWeek("2026-10-21"), "2026-10-19");
  assert.deepEqual(agendaRange("2026-10-21", "semana"), { startKey: "2026-10-19", endKey: "2026-10-26" });
  assert.deepEqual(agendaRange("2026-12-20", "mes"), { startKey: "2026-12-01", endKey: "2027-01-01" });
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(moveAgendaDate("2026-10-21", "semana", 1), "2026-10-28");
});

test("month grid includes full Monday-first rows without changing the monthly fetch range", () => {
  const december = monthGridDateKeys("2026-12-01");
  assert.deepEqual(december.slice(0, 2), ["2026-11-30", "2026-12-01"]);
  assert.equal(december.at(-1), "2027-01-03");
  assert.equal(december.length, 35);
  assert.equal(monthGridDateKeys("2021-02-01").length, 28);
  assert.equal(monthGridDateKeys("2021-05-01").length, 42);
  assert.ok(monthGridDateKeys("2024-02-01").includes("2024-02-29"));
});

test("period labels distinguish day, week and month across calendar years", () => {
  assert.equal(formatAgendaPeriod("2026-12-01", "dia"), "01 de dezembro de 2026");
  assert.equal(formatAgendaPeriod("2026-12-01", "semana"), "30 de nov. – 06 de dez. de 2026");
  assert.equal(formatAgendaPeriod("2026-12-01", "mes"), "Dezembro de 2026");
  assert.equal(formatAgendaPeriod("2027-01-01", "semana"), "28 de dez. de 2026 – 03 de jan. de 2027");
  assert.equal(formatAgendaPeriod(moveAgendaDate("2026-12-31", "mes", 1), "mes"), "Janeiro de 2027");
});

test("events are grouped by professional timezone and sorted chronologically", () => {
  const grouped = eventsByDate([
    { id: "late", inicio: "2026-10-22T00:30:00.000Z" },
    { id: "early", inicio: "2026-10-21T10:00:00.000Z" },
  ]);
  assert.deepEqual(grouped["2026-10-21"].map((item) => item.id), ["early", "late"]);
});

test("form validation supports personal events and requires students for appointments", () => {
  const base = { titulo: "Bloqueio", tipo: "bloqueio", data: "2026-10-21", inicio: "08:00", fim: "09:00", alunoIds: [], frequencia: "nenhuma" };
  assert.equal(validateAgendaForm(base).valid, true);
  const appointment = validateAgendaForm({ ...base, tipo: "atendimento" });
  assert.equal(appointment.valid, false);
  assert.match(appointment.errors.alunoIds, /aluno/);
});

test("form validation rejects invalid, reversed and cross-midnight intervals", () => {
  const base = { titulo: "Bloqueio", tipo: "bloqueio", data: "2026-10-21", alunoIds: [], frequencia: "nenhuma" };
  assert.match(validateAgendaForm({ ...base, inicio: "09:30", fim: "09:30" }).errors.fim, /posterior/);
  assert.match(validateAgendaForm({ ...base, inicio: "19:45", fim: "18:00" }).errors.fim, /mesmo dia/);
  assert.match(validateAgendaForm({ ...base, inicio: "23:30", fim: "00:30" }).errors.fim, /mesmo dia/);
  assert.match(validateAgendaForm({ ...base, inicio: "25:00", fim: "26:00" }).errors.inicio, /válido/);
});

test("form validation explains when the default duration would cross midnight", () => {
  const result = validateAgendaForm({
    titulo: "Bloqueio", tipo: "bloqueio", data: "2026-10-21", inicio: "23:30", fim: "",
    alunoIds: [], frequencia: "nenhuma",
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.fim, /meia-noite/);
});

test("recurrence validation enforces bounded series", () => {
  const result = validateAgendaForm({
    titulo: "Turma", tipo: "atendimento", data: "2026-10-21", inicio: "07:00", fim: "08:00",
    alunoIds: ["student"], frequencia: "dias_semana", diasSemana: [1, 3, 5],
    terminoRecorrencia: "quantidade", quantidade: 367,
  });
  assert.equal(result.valid, false);
  assert.match(result.errors.quantidade, /366/);
});
