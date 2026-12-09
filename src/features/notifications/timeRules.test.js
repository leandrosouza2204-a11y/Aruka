import test from 'node:test';
import assert from 'node:assert/strict';
import { isQuietTime, selectReminderWindow } from './timeRules.js';

test('quiet hours cross midnight in Sao Paulo, inclusive start and exclusive end', () => {
  assert.equal(isQuietTime(new Date('2026-12-10T00:59:00Z')), false);
  assert.equal(isQuietTime(new Date('2026-12-10T01:00:00Z')), true);
  assert.equal(isQuietTime(new Date('2026-12-10T09:59:00Z')), true);
  assert.equal(isQuietTime(new Date('2026-12-10T10:00:00Z')), false);
});

test('quiet hours support daytime, disabled equal bounds and invalid input', () => {
  assert.equal(isQuietTime(new Date('2026-12-10T15:00:00Z'), '09:00', '17:00'), true);
  assert.equal(isQuietTime(new Date('2026-12-10T15:00:00Z'), '09:00', '09:00'), false);
  assert.throws(() => isQuietTime(new Date(), '24:00', '07:00'), RangeError);
});

test('only closest elapsed reminder is selected and expired events are ignored', () => {
  const event = '2026-12-10T12:00:00Z';
  assert.equal(selectReminderWindow(event, '2026-12-08T11:00:00Z', [2880, 1440, 120]), null);
  assert.equal(selectReminderWindow(event, '2026-12-10T11:00:00Z', [2880, 1440, 120]), 120);
  assert.equal(selectReminderWindow(event, event, [2880, 1440, 120]), null);
  assert.equal(selectReminderWindow('invalid', event, [120]), null);
});
