import test from "node:test";
import assert from "node:assert/strict";
import { summarizeWeek } from "./dashboardWeek.js";

test("weekly totals exclude cancelled and out-of-week events and sort upcoming", () => {
  const event = (id, inicio, status = "agendado") => ({ id, inicio, fim: inicio, status });
  const events = [event("last", "2026-01-04T15:00:00Z"), event("cancel", "2025-12-30T15:00:00Z", "cancelado"), event("early", "2025-12-30T14:00:00Z"), event("outside", "2025-12-28T15:00:00Z"), event("done", "2025-12-31T15:00:00Z", "concluido")];
  const result = summarizeWeek(events, "2025-12-29", new Date("2025-12-29T12:00:00Z"));
  assert.deepEqual(result.counts, [0, 1, 1, 0, 0, 0, 1]);
  assert.deepEqual(result.upcoming.map(item => item.id), ["early", "last"]);
  assert.equal(result.events.length, 3);
});
test("empty week contains seven zero counts", () => {
  assert.deepEqual(summarizeWeek([], "2026-01-05").counts, [0, 0, 0, 0, 0, 0, 0]);
});

test("confirmed appointments remain in the upcoming list", () => {
  const events = [{ id: "confirmed", inicio: "2026-01-05T12:00:00Z", fim: "2026-01-05T13:00:00Z", status: "confirmado" }];
  assert.deepEqual(summarizeWeek(events, "2026-01-05", new Date("2026-01-05T11:00:00Z")).upcoming.map(item => item.id), ["confirmed"]);
});
