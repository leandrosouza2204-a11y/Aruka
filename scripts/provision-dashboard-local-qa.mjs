import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { addDays, startOfWeek, todayKey } from "../src/features/agenda/utils/agendaDate.js";
import { loadQaEnvFile } from "./lib/qa-environment-guard.mjs";

// Fixed IDs are reserved for this dataset. Existing rows are never updated or deleted.
loadQaEnvFile();
const url = new URL(process.env.VITE_SUPABASE_URL || "");
if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.port !== "54321" || process.env.QA_ENVIRONMENT !== "local_qa" || process.env.QA_USER_EMAIL !== "qa.local@aruka.test") throw new Error("LOCAL_QA_GUARD_FAILED");
const source = readFileSync("scripts/lib/local-supabase-runtime.mjs", "utf8");
const anon = source.match(/const DEFAULT_LOCAL_ANON_KEY\s*=\s*"([^"]+)"/)?.[1];
if (!anon || !process.env.QA_USER_PASSWORD) throw new Error("LOCAL_QA_CREDENTIALS_MISSING");
const client = createClient(url.origin, anon, { auth: { persistSession: false, autoRefreshToken: false } });
const login = await client.auth.signInWithPassword({ email: process.env.QA_USER_EMAIL, password: process.env.QA_USER_PASSWORD });
if (login.error || login.data.user?.email !== "qa.local@aruka.test") throw new Error("LOCAL_QA_AUTH_FAILED");
const user = login.data.user.id;
const id = (section, n) => `adca0000-0000-4000-8${section}00-${String(n).padStart(12, "0")}`;
const today = todayKey();
const week = startOfWeek(today);
async function insertMissing(table, rows) {
  const ids = rows.map(row => row.id);
  const existing = await client.from(table).select("id").in("id", ids);
  if (existing.error) throw new Error(`${table}: READ_FAILED`);
  const found = new Set(existing.data.map(row => row.id));
  const missing = rows.filter(row => !found.has(row.id));
  if (missing.length) {
    const inserted = await client.from(table).insert(missing);
    if (inserted.error) throw new Error(`${table}: INSERT_FAILED ${inserted.error.code || ""}`);
  }
  console.log(`${table.toUpperCase()}_EXISTING=${found.size} INSERTED=${missing.length}`);
}
const students = Array.from({ length: 7 }, (_, i) => ({ id: id(1, i + 1), user_id: user, nome: `Dashboard QA ${i + 1}`, whatsapp: "", inicio: addDays(today, -30), vencimento: addDays(today, i === 3 ? -4 : 30), plano: "", valor: i === 6 ? 123456.78 : 250, status: i === 4 ? "Inativo" : "Ativo", acompanhamento_status: i === 4 ? "encerrado" : "ativo", observacoes: "fixture:dashboard-analytics-v1" }));
await insertMissing("alunos", students);
const workouts = [30, 3, -2].map((offset, i) => ({ id: id(2, i + 1), user_id: user, aluno_id: students[i].id, nome_rotina: `Dashboard QA rotina ${i + 1}`, status: "Ativo", data_inicio: addDays(today, -10), data_revisao: addDays(today, offset), observacoes: "fixture:dashboard-analytics-v1" }));
await insertMissing("treinos", workouts);
await insertMissing("avaliacoes", [{ id: id(3, 1), user_id: user, aluno_id: students[5].id, data_avaliacao: addDays(today, -5), status: "inicial", observacoes: "fixture:dashboard-analytics-v1" }]);
const payments = [0, -8, -35, -65].map((offset, i) => ({ id: id(4, i + 1), user_id: user, aluno_id: students[i].id, plano: "", valor: i === 0 ? 12345.67 : 200 + i * 50, data_pagamento: addDays(today, offset), forma_pagamento: "pix", tipo_movimento: "pagamento_avulso", observacao: "fixture:dashboard-analytics-v1", observacoes: "fixture:dashboard-analytics-v1" }));
await insertMissing("pagamentos", payments);
const appointments = [
  [today, "18:00", "Atendimento QA hoje", "atendimento", "agendado"],
  [addDays(week, 2), "08:00", "Avaliação QA", "outro", "agendado"],
  [addDays(week, -2), "07:00", "Agenda QA anterior", "pessoal", "agendado"],
  [addDays(week, 8), "07:00", "Agenda QA próxima", "pessoal", "agendado"],
  [today, "20:00", "Agenda QA cancelada", "pessoal", "cancelado"],
].map(([day, time, title, type, status], i) => ({ id: id(5, i + 1), profissional_id: user, titulo: title, tipo: type, status, inicio: `${day}T${time}:00-03:00`, fim: `${day}T${time.slice(0,2)}:30:00-03:00`, observacoes: "fixture:dashboard-analytics-v1" }));
await insertMissing("agenda_compromissos", appointments);
const firstRecurring = `${addDays(week, 1)}T06:00:00-03:00`;
const secondRecurring = `${addDays(week, 8)}T06:00:00-03:00`;
const seriesId = id(6, 1);
await insertMissing("agenda_series", [{ id: seriesId, profissional_id: user, titulo: "Dashboard QA recorrente", tipo: "pessoal", observacoes: "fixture:dashboard-analytics-v1", frequencia: "semanal", intervalo: 1, primeiro_inicio: firstRecurring, duracao_minutos: 30, limite_ocorrencias: 2, quantidade_ocorrencias: 2, client_request_id: id(9, 1) }]);
await insertMissing("agenda_compromissos", [
  { id: id(5, 6), profissional_id: user, serie_id: seriesId, ocorrencia_original: firstRecurring, titulo: "Dashboard QA recorrente", tipo: "pessoal", status: "agendado", inicio: firstRecurring, fim: `${addDays(week, 1)}T06:30:00-03:00`, is_exception: false, observacoes: "fixture:dashboard-analytics-v1" },
  { id: id(5, 7), profissional_id: user, serie_id: seriesId, ocorrencia_original: secondRecurring, titulo: "Dashboard QA recorrente cancelado", tipo: "pessoal", status: "cancelado", inicio: secondRecurring, fim: `${addDays(week, 8)}T06:30:00-03:00`, is_exception: true, observacoes: "fixture:dashboard-analytics-v1" },
  { id: id(5, 8), profissional_id: user, serie_id: null, ocorrencia_original: null, titulo: "Dashboard QA atravessa semana", tipo: "pessoal", status: "agendado", inicio: `${addDays(week, -1)}T23:30:00-03:00`, fim: `${week}T00:30:00-03:00`, is_exception: false, observacoes: "fixture:dashboard-analytics-v1" },
]);
await insertMissing("agenda_excecoes", [{ id: id(7, 1), serie_id: seriesId, compromisso_id: id(5, 7), profissional_id: user, ocorrencia_original: secondRecurring, acao: "cancelada" }]);
const participant = { compromisso_id: appointments[0].id, aluno_id: students[0].id, profissional_id: user };
const participantLookup = await client.from("agenda_participantes").select("compromisso_id").eq("compromisso_id", participant.compromisso_id).eq("aluno_id", participant.aluno_id);
if (participantLookup.error) throw new Error("AGENDA_PARTICIPANTE_READ_FAILED");
if (!participantLookup.data.length) {
  const inserted = await client.from("agenda_participantes").insert(participant);
  if (inserted.error) throw new Error(`AGENDA_PARTICIPANTE_INSERT_FAILED ${inserted.error.code || ""}`);
}
console.log(`AGENDA_PARTICIPANTE_INSERTED=${participantLookup.data.length ? 0 : 1}`);
console.log("QA_FIXTURE_DATASET_VERSION=dashboard-analytics-v1");
