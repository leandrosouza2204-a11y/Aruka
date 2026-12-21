const bindingCache = 'aruka-push-device-v1';
const bindingPath = '/__aruka_push_binding__';
const receiptVersion = 'aruka-push-receipt-v1';
const receiptRetentionMs = 2 * 60 * 60 * 1000;
const receiptLimit = 32;
const receiptDeadlineMs = 750;
const receiptDatabase = 'aruka-push-receipts-v1';
const receiptErrors = new Set(['AbortError', 'DataError', 'InvalidStateError', 'NetworkError',
  'NotAllowedError', 'NotFoundError', 'NotSupportedError', 'QuotaExceededError', 'SecurityError',
  'SyntaxError', 'TimeoutError', 'TypeError', 'Error']);
const isReceiptId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const receiptStages = new Set(['push.received', 'push.payload.read', 'push.payload.parsed', 'push.payload.error',
  'push.payload.validated', 'binding.read', 'binding.read.error', 'notification.show.start', 'notification.show.success',
  'notification.show.error', 'notification.show.skipped', 'notification.click', 'notification.click.skipped',
  'notification.click.success', 'notification.click.error', 'notification.close']);
const receiptOutcomes = new Set(['ok', 'start', 'failed', 'absent', 'ignored']);
const receiptFacts = ['payloadPresent', 'subscriptionIdValid', 'deliveryIdValid', 'bindingPresent', 'bindingMatches'];

function safeReceiptReport(report) {
  if (!report || !isReceiptId(report.correlationId) || !Number.isFinite(Date.parse(report.timestamp)) ||
      report.workerVersion !== receiptVersion || !['push', 'click', 'close'].includes(report.kind) ||
      !Array.isArray(report.steps)) return null;
  const duration = value => Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return { correlationId: report.correlationId, timestamp: new Date(report.timestamp).toISOString(),
    workerVersion: receiptVersion, kind: report.kind, durationMs: duration(report.durationMs),
    steps: report.steps.filter(step => step && receiptStages.has(step.stage) && receiptOutcomes.has(step.outcome))
      .slice(0, 16).map(step => ({ stage: step.stage, outcome: step.outcome, atMs: duration(step.atMs),
        ...Object.fromEntries(receiptFacts.filter(key => typeof step[key] === 'boolean').map(key => [key, step[key]])),
        ...(step.errorName && { errorName: receiptErrors.has(step.errorName) ? step.errorName : 'unknown' }) })) };
}

// One bounded transaction retains at most 32 event traces across all accounts.
// The subscription ID is an internal partition key, never part of the report.
function receiptStorage(record, scopes = []) {
  return new Promise((resolve, reject) => {
    let database, transaction, finished = false;
    const timer = self.setTimeout(() => finish(new Error('Storage timeout')), receiptDeadlineMs);
    function finish(error, result) {
      if (finished) return;
      finished = true;
      self.clearTimeout(timer);
      if (error) {
        try { transaction?.abort(); } catch { /* already completed */ }
      }
      database?.close();
      if (error) reject(error); else resolve(result);
    }
    try {
      const request = self.indexedDB.open(receiptDatabase, 1);
      request.onupgradeneeded = () => {
        if (finished) { request.transaction.abort(); return; }
        request.result.createObjectStore('events', { keyPath: 'key' });
      };
      request.onerror = request.onblocked = () => finish(new Error('Storage unavailable'));
      request.onsuccess = () => {
        database = request.result;
        if (finished) { database.close(); return; }
        try {
          transaction = database.transaction('events', 'readwrite');
          const store = transaction.objectStore('events');
          if (record) store.put(record);
          const all = store.getAll();
          let reports = [];
          all.onsuccess = () => {
            const cutoff = Date.now() - receiptRetentionMs;
            const retained = all.result.filter(item => item.createdAt > cutoff && isReceiptId(item.key) && isReceiptId(item.scope))
              .sort((a, b) => b.createdAt - a.createdAt || b.key.localeCompare(a.key)).slice(0, receiptLimit);
            const keys = new Set(retained.map(item => item.key));
            for (const item of all.result) if (!keys.has(item.key)) store.delete(item.key);
            reports = retained.filter(item => scopes.includes(item.scope)).map(item => safeReceiptReport(item.report)).filter(Boolean);
          };
          transaction.oncomplete = () => finish(null, reports);
          transaction.onerror = transaction.onabort = () => finish(new Error('Storage failed'));
        } catch (error) { finish(error); }
      };
    } catch (error) { finish(error); }
  });
}

function receiptTrace(kind) {
  try {
    const key = self.crypto.randomUUID();
    const createdAt = Date.now();
    const report = { correlationId: key, timestamp: new Date(createdAt).toISOString(), workerVersion: receiptVersion,
      kind, durationMs: 0, steps: [] };
    let writes = Promise.resolve();
    return {
      correlate(value) { if (isReceiptId(value)) report.correlationId = value; },
      mark(stage, outcome, facts = {}, error) {
        try {
          const atMs = Math.max(0, Date.now() - createdAt);
          report.durationMs = atMs;
          const safeFacts = Object.fromEntries(receiptFacts.filter(key => typeof facts[key] === 'boolean').map(key => [key, facts[key]]));
          report.steps.push({ stage, outcome, atMs, ...safeFacts,
            ...(error && { errorName: receiptErrors.has(error.name) ? error.name : 'unknown' }) });
        } catch { /* logging must never affect delivery */ }
      },
      checkpoint(scope) {
        if (!isReceiptId(scope)) return writes;
        // Snapshot now and serialize writes for this event. Storage is never
        // awaited before displaying a notification or navigating on click.
        try {
          const record = { key, scope, createdAt, report: safeReceiptReport(report) };
          if (record.report) writes = writes.then(() => receiptStorage(record)).catch(() => {});
        } catch { /* logging must never affect delivery */ }
        return writes;
      },
    };
  } catch { return null; }
}

async function receiptProbe(operation) {
  let timer;
  try {
    return await Promise.race([Promise.resolve().then(operation), new Promise(resolve => {
      timer = self.setTimeout(() => resolve({ available: false }), receiptDeadlineMs);
    })]);
  } catch { return { available: false }; }
  finally { self.clearTimeout(timer); }
}

// Workbox's prompt sends this message after the user confirms the update.
// Keep the worker alive until activation has been requested.
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
  if (event.data?.type === 'ARUKA_PUSH_RECEIPT_REPORT' && event.ports?.[0]) {
    event.waitUntil((async () => {
      const ids = event.data.subscriptionIds;
      const scopes = Array.isArray(ids) && ids.length <= receiptLimit ? ids.filter(isReceiptId) : [];
      const report = { schema: receiptVersion, workerVersion: receiptVersion, timestamp: new Date().toISOString(),
        retentionMinutes: receiptRetentionMs / 60000, recordLimit: receiptLimit, coverage: 'best-effort',
        storageStatus: 'unavailable', records: [] };
      if (scopes.length) {
        try { report.records = await receiptStorage(null, scopes); report.storageStatus = 'available'; } catch { /* best effort */ }
        report.binding = await receiptProbe(async () => {
          const binding = await currentBinding();
          return { available: true, exists: Boolean(binding), matchesCurrentSession: scopes.includes(binding?.id) };
        });
        report.nativeSubscription = await receiptProbe(async () => ({ available: true,
          exists: Boolean(await self.registration.pushManager.getSubscription()) }));
      }
      event.ports[0].postMessage(report);
    })());
  }
});

async function currentBinding() {
  const stored = await (await caches.open(bindingCache)).match(bindingPath);
  return stored ? await stored.json() : null;
}

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    const trace = receiptTrace('push');
    let message, scope, stage = 'push.payload.read';
    try {
      trace?.mark('push.received', 'ok', { payloadPresent: Boolean(event.data) });
      trace?.mark(stage, 'start');
      try { message = event.data?.json(); } catch (error) {
        trace?.mark('push.payload.error', 'failed', {}, error);
        if (trace) {
          const result = await receiptProbe(async () => ({ scope: (await currentBinding())?.id }));
          scope = result.scope;
        }
        return;
      }
      trace?.mark('push.payload.parsed', event.data ? 'ok' : 'absent');
      scope = isReceiptId(message?.subscription) ? message.subscription : undefined;
      if (scope) trace?.correlate(message?.delivery);
      trace?.mark('push.payload.validated', 'ok', { subscriptionIdValid: Boolean(scope), deliveryIdValid: isReceiptId(message?.delivery) });
      trace?.checkpoint(scope);
      stage = 'binding.read';
      const binding = await currentBinding();
      if (!scope && isReceiptId(binding?.id)) scope = binding.id;
      trace?.mark(stage, 'ok', { bindingPresent: Boolean(binding), bindingMatches: Boolean(binding && message?.subscription === binding.id) });
      if (!binding || message?.subscription !== binding.id ||
          !/^[0-9a-f-]{36}$/i.test(message?.delivery ?? '')) {
        trace?.mark('notification.show.skipped', 'ignored');
        return;
      }
      stage = 'notification.show';
      trace?.mark('notification.show.start', 'start');
      trace?.checkpoint(scope);
      await self.registration.showNotification('Aruka', {
        body: 'Você tem uma nova notificação.',
        icon: '/pwa/icon-192.png',
        tag: 'aruka:' + message.delivery,
        data: { subscription: binding.id },
      });
      trace?.mark('notification.show.success', 'ok');
    } catch (error) {
      trace?.mark(stage + '.error', 'failed', {}, error);
      throw error;
    } finally { await trace?.checkpoint(scope); }
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const trace = receiptTrace('click');
    const scope = event.notification.data?.subscription;
    trace?.correlate(event.notification.tag?.slice(6));
    trace?.mark('notification.click', 'start');
    trace?.checkpoint(scope);
    try {
      const binding = await currentBinding();
      if (!binding || scope !== binding.id) { trace?.mark('notification.click.skipped', 'ignored'); return; }
      const destination = new URL('/dashboard?notificacoes=1', self.location.origin).href;
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const window = windows.find(client => new URL(client.url).origin === self.location.origin);
      if (window) {
        try {
          const navigated = await window.navigate(destination);
          if (navigated) { await navigated.focus(); trace?.mark('notification.click.success', 'ok'); return; }
        } catch { /* The client may have closed. */ }
      }
      await self.clients.openWindow(destination);
      trace?.mark('notification.click.success', 'ok');
    } catch (error) {
      trace?.mark('notification.click.error', 'failed', {}, error);
      throw error;
    } finally { await trace?.checkpoint(scope); }
  })());
});

self.addEventListener('notificationclose', event => {
  const trace = receiptTrace('close');
  if (!trace || !event.notification.tag?.startsWith('aruka:')) return;
  trace.correlate(event.notification.tag.slice(6));
  trace.mark('notification.close', 'ok');
  event.waitUntil(trace.checkpoint(event.notification.data?.subscription));
});
