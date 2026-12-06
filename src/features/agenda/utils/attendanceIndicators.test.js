import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeAttendanceMonth } from './attendanceIndicators.js';

const now = new Date('2026-12-15T15:00:00Z');
const row = (id, status, inicio, fim) => ({ id, status, tipo: 'atendimento', inicio, fim });
test('indicadores usam aulas distintas e excluem futuros e cancelados das taxas', () => {
  const done = row('a', 'concluido', '2026-12-01T12:00:00Z', '2026-12-01T13:00:00Z');
  const rows = [done, done, row('b', 'falta', '2026-12-02T12:00:00Z', '2026-12-02T13:00:00Z'), row('c', 'agendado', '2026-12-03T12:00:00Z', '2026-12-03T13:00:00Z'), row('d', 'cancelado', '2026-12-04T12:00:00Z', '2026-12-04T13:00:00Z'), row('e', 'confirmado', '2026-12-31T12:00:00Z', '2026-12-31T13:00:00Z')];
  const changes = [{ id: '1', tipo: 'reagendamento', ocorrido_em: '2026-12-30T12:00:00Z' }, { id: '2', tipo: 'reagendamento', ocorrido_em: '2027-01-01T03:00:00Z' }];
  const result = summarizeAttendanceMonth(rows, changes, '2026-12', now);
  assert.deepEqual([result.previstas, result.realizadas, result.faltas, result.cancelamentos, result.pendentes, result.reagendamentos], [4, 1, 1, 1, 1, 1]);
  assert.equal(result.taxaRealizacao, 100 / 3); assert.equal(result.presencaObservada, 50); assert.equal(result.ocupacao, null);
});
test('sem denominador apresenta indisponível e destaca dados futuros inconsistentes', () => {
  const result = summarizeAttendanceMonth([row('future', 'concluido', '2026-12-31T12:00:00Z', '2026-12-31T13:00:00Z')], [], '2026-12', now);
  assert.equal(result.taxaRealizacao, null); assert.equal(result.presencaObservada, null); assert.equal(result.inconsistenciasTemporais, 1);
});
