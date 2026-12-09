import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateAgendaReminder } from './agendaRules.js';

const item = { id: 'appointment', profissional_id: 'owner', tipo: 'atendimento', status: 'agendado', inicio: '2026-12-10T12:00:00Z', fim: '2026-12-10T13:00:00Z' };
test('confirmation chooses nearest elapsed window and confirmed suppresses it', () => {
  assert.deepEqual(evaluateAgendaReminder(item, '2026-12-09T13:00:00Z'), [{ type: 'confirmation_pending', leadMinutes: 1440 }]);
  assert.deepEqual(evaluateAgendaReminder({ ...item, status: 'confirmado' }, '2026-12-09T13:00:00Z'), []);
});
test('near appointment can need both confirmation and upcoming, cancelled yields nothing', () => {
  assert.deepEqual(evaluateAgendaReminder(item, '2026-12-10T11:00:00Z').map(x => x.type), ['confirmation_pending', 'upcoming']);
  assert.deepEqual(evaluateAgendaReminder({ ...item, status: 'cancelado' }, '2026-12-10T11:00:00Z'), []);
});
test('classification applies only after end and activation and never classifies automatically', () => {
  assert.deepEqual(evaluateAgendaReminder(item, '2026-12-10T13:00:00Z', { activatedAt: '2026-12-10T12:00:00Z' }), [{ type: 'classification_pending', leadMinutes: 0 }]);
  assert.deepEqual(evaluateAgendaReminder(item, '2026-12-10T13:00:00Z', { activatedAt: '2026-12-10T13:01:00Z' }), []);
  assert.deepEqual(evaluateAgendaReminder({ ...item, status: 'concluido' }, '2026-12-10T13:10:00Z', { activatedAt: '2026-12-10T12:00:00Z' }), []);
});
