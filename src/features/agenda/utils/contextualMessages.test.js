import test from 'node:test';
import assert from 'node:assert/strict';
import { contextualAgendaMessage } from './contextualMessages.js';

test('modelos usam horário da agenda e contexto anterior explícito', () => {
  const event = { inicio: '2027-01-01T02:30:00Z' };
  assert.match(contextualAgendaMessage('confirmacao', 'Ana Silva', event), /Ana! Tudo bem\?[\s\S]*31\/12\/2026, às 23:30/);
  assert.match(contextualAgendaMessage('cancelamento', 'Ana', event), /foi cancelada/);
  const moved = contextualAgendaMessage('reagendamento', 'Ana', event, { inicio: '2026-12-01T13:00:00Z' });
  assert.match(moved, /01\/12\/2026, às 10:00[\s\S]*31\/12\/2026, às 23:30/);
  assert.throws(() => contextualAgendaMessage('reagendamento', 'Ana', event), /Contexto insuficiente/);
});
