import { addDays, eventDateKey } from "../../agenda/utils/agendaDate.js";

export function summarizeWeek(events, week, now = new Date()) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const active = events.filter(event => event.status !== "cancelado" && days.includes(eventDateKey(event.inicio)));
  const counts = days.map(day => active.filter(event => eventDateKey(event.inicio) === day).length);
  const upcoming = active.filter(event => ["agendado", "confirmado"].includes(event.status) && new Date(event.fim).getTime() >= now.getTime())
    .sort((a, b) => new Date(a.inicio) - new Date(b.inicio)).slice(0, 3);
  return { days, events: active, counts, upcoming };
}
