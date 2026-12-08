import { parseAgendaTime, suggestAgendaEndTime } from "./agendaTime.js";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export const AGENDA_TIME_ZONE = "America/Sao_Paulo";
export const AGENDA_VIEWS = ["dia", "semana", "mes"];

export function todayKey(now = new Date(), timeZone = AGENDA_TIME_ZONE) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(dateKey, amount) {
  assertDateKey(dateKey);
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

export function startOfWeek(dateKey) {
  assertDateKey(dateKey);
  const day = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
  return addDays(dateKey, day === 0 ? -6 : 1 - day);
}

export function agendaRange(dateKey, view) {
  assertDateKey(dateKey);
  if (view === "dia") return { startKey: dateKey, endKey: addDays(dateKey, 1) };
  if (view === "semana") {
    const startKey = startOfWeek(dateKey);
    return { startKey, endKey: addDays(startKey, 7) };
  }
  const [year, month] = dateKey.split("-").map(Number);
  const startKey = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  return { startKey, endKey: nextMonth };
}

export function visibleDateKeys(dateKey, view) {
  const { startKey, endKey } = agendaRange(dateKey, view);
  const keys = [];
  for (let cursor = startKey; cursor < endKey; cursor = addDays(cursor, 1)) keys.push(cursor);
  return keys;
}

export function monthGridDateKeys(dateKey) {
  const month = agendaRange(dateKey, "mes");
  const start = startOfWeek(month.startKey);
  const end = addDays(startOfWeek(addDays(month.endKey, -1)), 7);
  const keys = [];
  for (let cursor = start; cursor < end; cursor = addDays(cursor, 1)) keys.push(cursor);
  return keys;
}

export function moveAgendaDate(dateKey, view, direction) {
  if (view === "dia") return addDays(dateKey, direction);
  if (view === "semana") return addDays(dateKey, direction * 7);
  const [year, month, day] = dateKey.split("-").map(Number);
  const moved = new Date(Date.UTC(year, month - 1 + direction, Math.min(day, 28)));
  return moved.toISOString().slice(0, 10);
}

export function localDateTimeToIso(dateKey, time) {
  assertDateKey(dateKey);
  const minutes = parseAgendaTime(time);
  if (minutes === null) throw new Error("Horário inválido.");
  const [year, month, day] = dateKey.split("-").map(Number);
  const target = Date.UTC(year, month - 1, day, Math.floor(minutes / 60), minutes % 60);
  const calendarDate = new Date(Date.UTC(year, month - 1, day));
  if (calendarDate.getUTCFullYear() !== year || calendarDate.getUTCMonth() !== month - 1 || calendarDate.getUTCDate() !== day) throw new Error("Data inválida.");
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: AGENDA_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  });
  let instant = target;
  for (let i = 0; i < 4; i++) {
    const parts = Object.fromEntries(formatter.formatToParts(new Date(instant)).map(({ type, value }) => [type, value]));
    const represented = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    const delta = target - represented;
    if (delta === 0) return new Date(instant).toISOString();
    instant += delta;
  }
  throw new Error("Horário inexistente no fuso da agenda.");
}

export function eventDateKey(isoValue, timeZone = AGENDA_TIME_ZONE) {
  return todayKey(new Date(isoValue), timeZone);
}

export function formatAgendaDate(dateKey, options = {}) {
  assertDateKey(dateKey);
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
    year: options.year ? "numeric" : undefined,
    weekday: options.weekday ? "short" : undefined,
  }).format(new Date(`${dateKey}T12:00:00.000Z`));
}

export function formatAgendaPeriod(dateKey, view) {
  assertDateKey(dateKey);
  const date = new Date(`${dateKey}T12:00:00.000Z`);
  const timeZone = "UTC";
  if (view === "dia") {
    return new Intl.DateTimeFormat("pt-BR", { timeZone, day: "2-digit", month: "long", year: "numeric" }).format(date);
  }
  if (view === "mes") {
    const month = new Intl.DateTimeFormat("pt-BR", { timeZone, month: "long", year: "numeric" }).format(date);
    return month[0].toLocaleUpperCase("pt-BR") + month.slice(1);
  }
  const { startKey, endKey } = agendaRange(dateKey, "semana");
  const lastDay = addDays(endKey, -1);
  const crossesYear = startKey.slice(0, 4) !== lastDay.slice(0, 4);
  return `${formatAgendaDate(startKey, { year: crossesYear })} – ${formatAgendaDate(lastDay, { year: true })}`;
}

export function formatAgendaTime(isoValue, timeZone = AGENDA_TIME_ZONE) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(isoValue));
}

export function eventsByDate(events, timeZone = AGENDA_TIME_ZONE) {
  return events.reduce((groups, event) => {
    const key = eventDateKey(event.inicio, timeZone);
    groups[key] ||= [];
    groups[key].push(event);
    groups[key].sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
    return groups;
  }, {});
}

export function validateAgendaForm(form) {
  const errors = {};
  if (!form.titulo?.trim()) errors.titulo = "Informe um título.";
  if (!form.data) errors.data = "Informe a data.";
  if (!form.inicio) errors.inicio = "Informe o início.";
  if (!form.fim) errors.fim = "Informe o término.";
  const startMinutes = parseAgendaTime(form.inicio);
  const endMinutes = parseAgendaTime(form.fim);
  if (form.inicio && startMinutes === null) errors.inicio = "Informe um horário inicial válido.";
  if (form.fim && endMinutes === null) errors.fim = "Informe um horário de término válido.";
  if (startMinutes !== null && !form.fim && suggestAgendaEndTime(form.inicio).crossesMidnight) {
    errors.fim = "A duração sugerida ultrapassaria a meia-noite. Escolha um término ainda hoje.";
  }
  if (startMinutes !== null && endMinutes !== null && endMinutes <= startMinutes) {
    errors.fim = "O término deve ser posterior ao início e ocorrer no mesmo dia.";
  }
  if (form.tipo === "atendimento" && !form.alunoIds?.length) {
    errors.alunoIds = "Selecione ao menos um aluno para o atendimento.";
  }
  if (form.frequencia !== "nenhuma") {
    if (form.frequencia === "dias_semana" && !form.diasSemana?.length) {
      errors.diasSemana = "Selecione ao menos um dia da semana.";
    }
    if (form.terminoRecorrencia === "quantidade") {
      const amount = Number(form.quantidade);
      if (!Number.isInteger(amount) || amount < 1 || amount > 366) {
        errors.quantidade = "Use entre 1 e 366 ocorrências.";
      }
    } else if (!form.terminaEm || form.terminaEm < form.data) {
      errors.terminaEm = "Informe uma data final válida.";
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

function assertDateKey(dateKey) {
  if (!DATE_KEY_PATTERN.test(dateKey || "")) throw new Error("Data inválida.");
}
