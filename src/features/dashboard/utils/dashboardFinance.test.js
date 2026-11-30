import test from "node:test";
import assert from "node:assert/strict";
import { financialRange, summarizePayments } from "./dashboardFinance.js";

test("financial ranges respect month and year boundaries", () => {
  assert.deepEqual(financialRange("previous", "2026-01-03"), { start: "2025-12-01", end: "2025-12-31" });
  assert.deepEqual(financialRange("30", "2026-01-03"), { start: "2025-12-05", end: "2026-01-03" });
  assert.deepEqual(financialRange("90", "2026-01-03"), { start: "2025-10-06", end: "2026-01-03" });
});
test("summary includes only payments within inclusive range and rejects invalid range", () => {
  const payments = [{ dataPagamento: "2025-12-31", valor: 10 }, { dataPagamento: "2026-01-01", valor: 20 }, { dataPagamento: "2026-01-03", valor: 30 }, { dataPagamento: "2026-01-04", valor: 40 }];
  assert.deepEqual(summarizePayments(payments, { start: "2025-12-31", end: "2026-01-03" }), { total: 60, lines: [{ key: "2025-12-31", total: 60 }] });
  assert.equal(summarizePayments(payments, { start: "2026-01-04", end: "2026-01-03" }), null);
});
test("short periods keep zero weeks and place receipts in the right week", () => {
  const result = summarizePayments([{ dataPagamento: "2026-01-10", valor: 90 }], { start: "2026-01-01", end: "2026-01-21" });
  assert.deepEqual(result.lines, [{ key: "2026-01-01", total: 0 }, { key: "2026-01-08", total: 90 }, { key: "2026-01-15", total: 0 }]);
});
