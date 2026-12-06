import assert from 'node:assert/strict';
import { test } from 'node:test';
import { financialSummaryValue } from './summaryState.js';

test('indicadores distinguem carregamento, erro e dados vazios confirmados', () => {
  assert.equal(financialSummaryValue(0, { loading: true, loadError: false }), '…');
  assert.equal(financialSummaryValue(0, { loading: false, loadError: true }), 'Indisponível');
  assert.equal(financialSummaryValue(0, { loading: false, loadError: false }), 0);
  assert.equal(financialSummaryValue('R$ 10,00', { loading: false, loadError: false }), 'R$ 10,00');
});
