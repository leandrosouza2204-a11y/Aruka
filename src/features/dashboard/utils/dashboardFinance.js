import { addDays } from "../../agenda/utils/agendaDate.js";

export function financialRange(preset, today, customStart = today, customEnd = today) {
  const first = `${today.slice(0, 7)}-01`;
  if (preset === "previous") {
    const end = addDays(first, -1);
    return { start: `${end.slice(0, 7)}-01`, end };
  }
  if (preset === "30") return { start: addDays(today, -29), end: today };
  if (preset === "90") return { start: addDays(today, -89), end: today };
  if (preset === "custom") return { start: customStart, end: customEnd };
  return { start: first, end: today };
}

export function summarizePayments(payments, range) {
  if (!range.start || !range.end || range.start > range.end) return null;
  const months = new Map();
  const length = Math.round((Date.parse(`${range.end}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) / 86400000) + 1;
  const useWeeks = length <= 31;
  if (useWeeks) {
    for (let offset = 0; offset < length; offset += 7) {
      months.set(addDays(range.start, offset), 0);
    }
  }
  for (const payment of payments) {
    const date = payment.dataPagamento?.slice(0, 10);
    if (!date || date < range.start || date > range.end) continue;
    const offset = Math.floor((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${range.start}T00:00:00Z`)) / 86400000);
    const key = useWeeks ? addDays(range.start, Math.floor(offset / 7) * 7) : date.slice(0, 7);
    months.set(key, (months.get(key) || 0) + Number(payment.valor || 0));
  }
  const lines = [...months].sort(([a], [b]) => a.localeCompare(b)).map(([key, total]) => ({ key, total }));
  return { total: lines.reduce((sum, item) => sum + item.total, 0), lines };
}
