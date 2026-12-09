import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../public/aruka-push.js', import.meta.url), 'utf8');
const delivery = '00000000-0000-4000-8000-000000000010';
const subscription = '00000000-0000-4000-8000-000000000020';

function fixture({ current = subscription, existingWindow = false } = {}) {
  const listeners = new Map();
  const calls = [];
  const window = {
    url: 'https://aruka.example/agenda',
    navigate: async url => { calls.push({ action: 'navigate', url }); return window; },
    focus: async () => calls.push({ action: 'focus' }),
  };
  const self = {
    location: { origin: 'https://aruka.example' },
    skipWaiting: async () => calls.push({ action: 'activate' }),
    registration: { showNotification: async (title, options) => calls.push({ action: 'show', title, options }) },
    clients: {
      matchAll: async () => existingWindow ? [window] : [],
      openWindow: async url => calls.push({ action: 'open', url }),
    },
    addEventListener: (type, handler) => listeners.set(type, handler),
  };
  const caches = { open: async () => ({ match: async () => ({ json: async () => ({ id: current }) }) }) };
  runInNewContext(source, { self, caches, URL });
  async function fire(type, data) {
    let pending;
    listeners.get(type)({ ...data, waitUntil: task => { pending = task; } });
    await pending;
  }
  return { calls, fire };
}

test('keeps the worker alive only when the update prompt requests activation', async () => {
  const current = fixture();
  await current.fire('message', { data: { type: 'OTHER' } });
  assert.deepEqual(current.calls, []);
  await current.fire('message', { data: { type: 'SKIP_WAITING' } });
  assert.deepEqual(current.calls, [{ action: 'activate' }]);
});

test('notification uses private lock screen copy and ignores other device bindings', async () => {
  const current = fixture();
  await current.fire('push', { data: { json: () => ({ delivery, subscription, body: 'Sensitive payload' }) } });
  assert.equal(current.calls.length, 1);
  assert.equal(current.calls[0].options.body, 'Você tem uma nova notificação.');
  assert.equal(current.calls[0].options.tag, 'aruka:' + delivery);

  const swapped = fixture({ current: 'other-account' });
  await swapped.fire('push', { data: { json: () => ({ delivery, subscription }) } });
  assert.deepEqual(swapped.calls, []);
});

test('click checks device binding and reuses only a same-origin window', async () => {
  for (const existingWindow of [false, true]) {
    const current = fixture({ existingWindow });
    await current.fire('notificationclick', { notification: { close() {}, data: { subscription } } });
    assert.deepEqual(current.calls, existingWindow
      ? [{ action: 'navigate', url: 'https://aruka.example/dashboard?notificacoes=1' }, { action: 'focus' }]
      : [{ action: 'open', url: 'https://aruka.example/dashboard?notificacoes=1' }]);
  }
  const swapped = fixture({ current: 'other-account' });
  await swapped.fire('notificationclick', { notification: { close() {}, data: { subscription } } });
  assert.deepEqual(swapped.calls, []);
});
