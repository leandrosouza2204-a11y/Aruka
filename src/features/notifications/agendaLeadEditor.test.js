import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatAgendaLeads, parseAgendaLeads } from './agendaLeadEditor.js';

const defaults = { confirmation_lead_minutes: 2880, reinforcement_lead_minutes: 1440, upcoming_lead_minutes: 120 };

test('conserva o valor salvo e apresenta os padrões em horas', () => {
  const editor = formatAgendaLeads(defaults);
  assert.deepEqual(Object.values(editor), ['48', '24', '2'].map(amount => ({ amount, unit: 'hours' })));
  assert.deepEqual(parseAgendaLeads(editor), defaults);
  const custom = { ...defaults, upcoming_lead_minutes: 95 };
  const customEditor = formatAgendaLeads(custom);
  assert.deepEqual(customEditor.upcoming_lead_minutes, { amount: '95', unit: 'minutes' });
  assert.deepEqual(parseAgendaLeads(customEditor), custom);
});

test('aceita dias, frações exatas em minutos e desativação com zero', () => {
  const editor = formatAgendaLeads(defaults);
  editor.confirmation_lead_minutes = { amount: '2', unit: 'days' };
  editor.upcoming_lead_minutes = { amount: '1.55', unit: 'hours' };
  assert.deepEqual(parseAgendaLeads(editor), { ...defaults, upcoming_lead_minutes: 93 });
  editor.confirmation_lead_minutes = { amount: '0', unit: 'days' };
  assert.equal(parseAgendaLeads(editor).confirmation_lead_minutes, 0);
});

test('rejeita minutos fracionários, limites excedidos e reforço fora de ordem', () => {
  const editor = formatAgendaLeads(defaults);
  for (const amount of ['0.01', '24.01', '', '-1']) {
    editor.upcoming_lead_minutes = { amount, unit: 'hours' };
    assert.equal(parseAgendaLeads(editor), null);
  }
  editor.upcoming_lead_minutes = { amount: '1', unit: 'days' };
  editor.reinforcement_lead_minutes = { amount: '48', unit: 'hours' };
  assert.equal(parseAgendaLeads(editor), null);
});
