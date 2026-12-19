import assert from 'node:assert/strict';
import { createECDH } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Execute the real enrollment and logout modules with isolated browser and
// Auth/PostgREST substitutes. No request leaves the process.
const root = resolve(process.argv[2]);
const fixed = process.argv.includes('--expect-fixed');
const publicKey = createECDH('prime256v1').generateKeys();
const state = { env: { VITE_WEB_PUSH_VAPID_PUBLIC_KEY: publicKey.toString('base64url') } };
const records = [];
globalThis.__arukaEnrollmentQa = state;

function source(path) { return readFileSync(resolve(root, path), 'utf8'); }
function asModule(text) { return import('data:text/javascript;base64,' + Buffer.from(text).toString('base64')); }
const deviceSource = source('src/features/notifications/pushDevice.js')
  .replace("import { supabase } from '../../services/supabase.js';", 'const supabase = globalThis.__arukaEnrollmentQa.supabase;')
  .replaceAll('import.meta.env', 'globalThis.__arukaEnrollmentQa.env');
assert.ok(!deviceSource.includes('../../services/supabase.js'));

let current, cache, native, rows, sequence, sessions, events, mode, gate;
function login(owner) {
  const token = `qa-${owner}-${++sequence}`;
  current = { owner, token, valid: true };
  sessions.set(token, current);
}
function reset() {
  cache = null;
  native = null;
  rows = new Map();
  sessions = new Map();
  sequence = 0;
  events = { subscribe: 0, unsubscribe: 0, registrations: [], nativeParamsValid: [], logout: 0, closedNotices: 0 };
  mode = { unsubscribe: 'success', subscribe: 'success', getSubscription: 'success', active: true, permission: 'granted', beforeDispatch: null };
  gate = null;
  login('A');
}
function subscription() {
  const endpoint = `https://fcm.googleapis.com/wp/qa-device-${++sequence}`;
  return {
    endpoint,
    options: { applicationServerKey: publicKey },
    toJSON() { return { endpoint, keys: { p256dh: 'qa-p256dh', auth: 'qa-auth' } }; },
    async unsubscribe() {
      events.unsubscribe++;
      if (mode.unsubscribe === 'throw') throw new DOMException('Synthetic browser failure', 'AbortError');
      if (mode.unsubscribe === 'still-present') return false;
      if (native === this) native = null;
      return mode.unsubscribe !== 'already-removed';
    },
  };
}
const manager = {
  async getSubscription() {
    if (mode.getSubscription === 'throw') throw new DOMException('Synthetic browser failure', 'AbortError');
    return native;
  },
  async subscribe(options) {
    events.subscribe++;
    events.nativeParamsValid.push(options.userVisibleOnly === true && Buffer.from(options.applicationServerKey).equals(publicKey));
    if (mode.subscribe === 'throw') throw new DOMException('Synthetic service failure', 'AbortError');
    if (mode.subscribe === 'pending') {
      gate = {};
      await new Promise(done => { gate.release = done; });
    }
    native ??= subscription();
    return native;
  },
};
const registration = {
  get active() { return mode.active ? { state: 'activated' } : null; },
  pushManager: manager,
  async getNotifications() { return [{ tag: 'aruka:qa', close() { events.closedNotices++; } }]; },
};
const notification = { get permission() { return mode.permission; }, async requestPermission() { return mode.permission; } };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { serviceWorker: {
  async getRegistration() { return registration; }, get ready() { return Promise.resolve(registration); },
} } });
globalThis.Notification = notification;
globalThis.window = { isSecureContext: true, Notification: notification, PushManager: function () {} };
globalThis.caches = globalThis.window.caches = { async open() { return {
  async match() { return cache ? new Response(JSON.stringify(cache)) : undefined; },
  async delete() { cache = null; return true; },
  async put(_path, response) { cache = await response.json(); },
}; } };

state.supabase = {
  auth: {
    async getUser(token) {
      const session = token ? sessions.get(token) : current;
      return { data: { user: session?.valid ? { id: session.owner } : null }, error: session?.valid ? null : new Error('No valid QA session') };
    },
    async getSession() {
      return { data: { session: current?.valid ? { user: { id: current.owner }, access_token: current.token } : null }, error: null };
    },
    async signOut() {
      if (current) {
        const owner = current.owner;
        for (const session of sessions.values()) if (session.owner === owner) session.valid = false;
        for (const [endpoint, row] of rows) if (row.owner === owner) rows.delete(endpoint);
      }
      current = null;
      events.logout++;
      return { error: null };
    },
  },
  rpc(name, args) {
    let authorization;
    const request = {
      setHeader(header, value) {
        if (header.toLowerCase() === 'authorization') authorization = value.replace(/^Bearer /, '');
        return request;
      },
      then(resolveResult, rejectResult) {
        return Promise.resolve().then(async () => {
          if (mode.beforeDispatch) { const action = mode.beforeDispatch; mode.beforeDispatch = null; await action(); }
          const actor = authorization ? sessions.get(authorization) : current;
          if (name !== 'smart_push_register') throw new Error('Unexpected QA RPC');
          events.registrations.push({ owner: actor?.owner ?? null, eligible: Boolean(actor?.valid), endpoint: args.p_endpoint });
          if (!actor?.valid) return { data: null, error: new Error('No valid QA session') };
          const previous = rows.get(args.p_endpoint);
          if (previous && previous.owner !== actor.owner) return { data: null, error: new Error('QA endpoint owned by another user') };
          const id = previous?.id ?? `qa-inscription-${++sequence}`;
          rows.set(args.p_endpoint, { id, owner: actor.owner, session: actor.token });
          return { data: id, error: null };
        }).then(resolveResult, rejectResult);
      },
    };
    return request;
  },
};

const device = await asModule(deviceSource);
state.device = device;
state.logoutContract = await asModule(source('src/services/logoutContract.js'));
const logoutSource = source('src/services/logoutService.js')
  .replace('import { markSessionLoggedOut } from "../hooks/useAutoLogout.js";', 'const markSessionLoggedOut = () => {};')
  .replace('import { supabase } from "./supabase.js";', 'const supabase = globalThis.__arukaEnrollmentQa.supabase;')
  .replace('import { clearPushBinding } from "../features/notifications/pushDevice.js";', 'const { clearPushBinding } = globalThis.__arukaEnrollmentQa.device;')
  .replace('import { completeLogout } from "./logoutContract.js";', 'const { completeLogout } = globalThis.__arukaEnrollmentQa.logoutContract;');
const { encerrarSessao } = await asModule(logoutSource);

async function activate() {
  try { return { ok: true, result: await device.activatePushDevice() }; }
  catch (error) { return { ok: false, stage: error.stage ?? 'unknown' }; }
}
function currentRows(owner) { return [...rows.values()].filter(row => row.owner === owner).length; }
function checkActive(owner) {
  assert.equal(rows.size, 1);
  assert.equal(currentRows(owner), 1);
  assert.equal(cache.owner, owner);
  assert.equal(cache.id, rows.get(native.endpoint).id);
  assert.equal(rows.get(native.endpoint).session, current.token);
  assert.ok(events.nativeParamsValid.every(Boolean));
}
async function run(name, execute) {
  reset();
  const result = await execute();
  records.push({ name, ...result });
}

await run('first enrollment and repeat verification', async () => {
  assert.equal((await activate()).result, 'activated');
  const id = cache.id;
  assert.equal((await activate()).result, 'activated');
  assert.equal(events.subscribe, 1);
  assert.equal(events.registrations.length, 2);
  assert.equal(cache.id, id);
  checkActive('A');
  return { pass: true, subscriptions: rows.size, nativeSubscribeCalls: events.subscribe };
});

await run('intentional logout and A to B to A', async () => {
  assert.equal((await activate()).result, 'activated');
  const original = native.endpoint;
  await encerrarSessao();
  assert.equal(rows.size, 0); assert.equal(cache, null); assert.equal(native, null);
  login('B'); assert.equal((await activate()).result, 'activated'); checkActive('B');
  const other = native.endpoint;
  assert.notEqual(other, original);
  await encerrarSessao(); login('A'); assert.equal((await activate()).result, 'activated'); checkActive('A');
  assert.notEqual(native.endpoint, original); assert.notEqual(native.endpoint, other);
  return { pass: true, subscriptions: rows.size, logoutCalls: events.logout };
});

await run('residual signature disappeared during unsubscribe', async () => {
  assert.equal((await activate()).result, 'activated');
  const prior = native.endpoint;
  mode.unsubscribe = 'throw'; await encerrarSessao();
  assert.equal(rows.size, 0); assert.equal(cache, null); assert.equal(native.endpoint, prior);
  login('B'); mode.unsubscribe = 'already-removed';
  const result = await activate();
  if (fixed) { assert.equal(result.ok, true); checkActive('B'); assert.notEqual(native.endpoint, prior); }
  else { assert.deepEqual(result, { ok: false, stage: 'browser-subscription' }); assert.equal(native, null); assert.equal(rows.size, 0); }
  return { pass: fixed, observed: result, residualRemoved: native?.endpoint !== prior, serverRows: rows.size };
});

await run('residual signature still exists after unsubscribe false', async () => {
  assert.equal((await activate()).result, 'activated');
  mode.unsubscribe = 'throw'; await encerrarSessao(); login('B'); mode.unsubscribe = 'still-present';
  const result = await activate();
  assert.deepEqual(result, { ok: false, stage: 'browser-subscription' });
  assert.ok(native); assert.equal(rows.size, 0); assert.equal(cache, null);
  return { pass: true, observed: result, noUnsafeRegistration: true };
});

await run('temporary native subscribe failure before RPC and recovery', async () => {
  mode.subscribe = 'throw';
  assert.deepEqual(await activate(), { ok: false, stage: 'browser-subscription' });
  assert.equal(events.registrations.length, 0);
  mode.subscribe = 'success'; assert.equal((await activate()).result, 'activated'); checkActive('A');
  return { pass: true, recovered: true, subscriptions: rows.size };
});

await run('getSubscription failure before RPC', async () => {
  mode.getSubscription = 'throw';
  assert.deepEqual(await activate(), { ok: false, stage: 'browser-subscription' });
  assert.equal(events.registrations.length, 0); assert.equal(rows.size, 0);
  return { pass: true, noRegistration: true };
});

await run('inactive service worker and blocked permission', async () => {
  mode.active = false; assert.deepEqual(await activate(), { ok: false, stage: 'service-worker' });
  mode.active = true; mode.permission = 'denied'; assert.equal((await activate()).result, 'denied');
  assert.equal(events.registrations.length, 0); assert.equal(events.subscribe, 0);
  return { pass: true, noRegistration: true };
});

await run('account changes while subscribe is pending', async () => {
  mode.subscribe = 'pending';
  const pending = activate();
  while (!gate?.release) await new Promise(done => setTimeout(done, 1));
  await encerrarSessao(); login('B'); mode.subscribe = 'success'; gate.release();
  const result = await pending;
  const wrongRows = currentRows('B');
  if (fixed) { assert.equal(result.ok, false); assert.equal(wrongRows, 0); }
  else { assert.deepEqual(result, { ok: false, stage: 'session' }); assert.equal(wrongRows, 1); }
  assert.equal(cache, null);
  if (fixed) { assert.equal((await activate()).result, 'activated'); checkActive('B'); }
  return { pass: fixed, observed: result, registrationsWithWrongAccount: wrongRows, recoveredForCurrentAccount: fixed };
});

await run('account changes at RPC dispatch', async () => {
  mode.beforeDispatch = async () => { await encerrarSessao(); login('B'); };
  const result = await activate();
  const wrongRows = currentRows('B');
  if (fixed) { assert.equal(result.ok, false); assert.equal(wrongRows, 0); }
  else { assert.deepEqual(result, { ok: false, stage: 'session' }); assert.equal(wrongRows, 1); }
  assert.equal(cache, null);
  if (fixed) { assert.equal((await activate()).result, 'activated'); checkActive('B'); }
  return { pass: fixed, observed: result, registrationsWithWrongAccount: wrongRows, recoveredForCurrentAccount: fixed };
});

await run('same-account authentication changes during native creation', async () => {
  mode.subscribe = 'pending';
  const pending = activate();
  while (!gate?.release) await new Promise(done => setTimeout(done, 1));
  login('A'); mode.subscribe = 'success'; gate.release();
  assert.equal((await pending).result, 'activated'); checkActive('A');
  return { pass: true, correctCurrentSession: true };
});

await run('concurrent checks on one account converge to a single endpoint', async () => {
  const outcomes = await Promise.all([activate(), activate()]);
  assert.ok(outcomes.every(result => result.result === 'activated'));
  checkActive('A');
  return { pass: true, subscriptions: rows.size, registrations: events.registrations.length };
});

await run('incompatible native key is replaced', async () => {
  assert.equal((await activate()).result, 'activated');
  const previous = native.endpoint;
  native.options.applicationServerKey = createECDH('prime256v1').generateKeys();
  // Simulate a browser-side key mismatch with the old server row retained.
  const result = await activate();
  assert.equal(result.result, 'activated');
  assert.notEqual(native.endpoint, previous);
  assert.equal(cache.id, rows.get(native.endpoint).id);
  assert.equal(rows.get(native.endpoint).owner, 'A');
  return { pass: true, replacedNativeEndpoint: true, previousServerRowRetainedByExistingContract: rows.has(previous) };
});

console.log(JSON.stringify({ fixed, cases: records, passed: records.filter(item => item.pass).length, total: records.length }, null, 2));
