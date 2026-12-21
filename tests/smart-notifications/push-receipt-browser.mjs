import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createCdpClient, evaluateCdp, getCdpWebSocketUrl, startChromeQa, removeQaProfileDir, sleep } from '../../scripts/lib/browser-qa-runtime.mjs';
import { stopOwnedProcessTree } from '../../scripts/lib/qa-process-cleanup.mjs';

const worker = readFileSync(new URL('../../public/aruka-push.js', import.meta.url));
const reader = readFileSync(new URL('../../src/features/notifications/pushReceiptDiagnostic.js', import.meta.url));
const baseline = spawnSync('git', ['show', '8dc0893:public/aruka-push.js'], { encoding: 'utf8' });
assert.equal(baseline.status, 0);
const scope = randomUUID(), otherScope = randomUUID(), delivery = randomUUID();
const profile = mkdtempSync(join(tmpdir(), 'aruka-receipt-qa-'));
const port = 47471;
let candidate = false;
const requests = [];
// The wrapper exists only on loopback to inject controlled faults into the
// production handler while exercising real IndexedDB and notification APIs.
const wrapper = `const handlers={}; const add=self.addEventListener.bind(self);
self.addEventListener=(type,handler)=>{handlers[type]=handler;add(type,handler);};
importScripts('/aruka-push.js');
add('message',event=>{if(event.data?.type!=='QA_FIRE')return;event.waitUntil((async()=>{
  const {kind,body,mode,scope,delivery}=event.data;
  const originalShow=self.registration.showNotification;
  const originalOpen=self.indexedDB.open;
  if(mode==='show-error')self.registration.showNotification=async()=>{throw new DOMException('private error message','NotAllowedError');};
  if(mode==='storage-error')self.indexedDB.open=()=>{throw new DOMException('private database detail','QuotaExceededError');};
  let task, failed=false;
  try { handlers[kind]({data:body===null?null:{json:()=>JSON.parse(body)},notification:{tag:'aruka:'+delivery,data:{subscription:scope},close(){}},waitUntil:p=>{task=p;}});await task; }
  catch {failed=true;}
  finally {self.registration.showNotification=originalShow;self.indexedDB.open=originalOpen;}
  event.ports[0].postMessage({failed});
})());});`;
const server = createServer((req, res) => {
  requests.push(req.url);
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/sw.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(candidate ? wrapper : "importScripts('/aruka-push.js');"); }
  else if (req.url === '/aruka-push.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(candidate ? worker : baseline.stdout); }
  else if (req.url === '/reader.js') { res.setHeader('Content-Type', 'application/javascript'); res.end(reader); }
  else if (req.url === '/pwa/icon-192.png') { res.setHeader('Content-Type', 'image/png'); res.end(readFileSync(new URL('../../public/pwa/icon-192.png', import.meta.url))); }
  else { res.setHeader('Content-Type', 'text/html'); res.end('<!doctype html><title>Receipt QA</title>'); }
});
let chrome, client;
const checks = [];
const pass = name => { checks.push(name); console.log(`PASS ${name}`); };
async function until(fn, predicate, timeout = 12000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const result = await fn();
    if (predicate(result)) return result;
    await sleep(100);
  }
  throw new Error('Timed out waiting for QA condition');
}
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  chrome = (await startChromeQa({ cdpPort: port, profileDir: profile })).child;
  client = createCdpClient(await getCdpWebSocketUrl(port));
  await client.ready;
  const evaluate = expression => evaluateCdp(client, expression);
  await client.send('Page.enable');
  await client.send('ServiceWorker.enable');
  await client.send('Browser.grantPermissions', { origin, permissions: ['notifications'] });
  await client.send('Page.navigate', { url: origin });
  await until(() => evaluate('document.readyState'), value => value === 'complete');
  await evaluate(`navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready).then(()=>true)`);
  const registration = await until(async () => client.takeEvent('ServiceWorker.workerRegistrationUpdated')
    ?.params.registrations.find(item => item.scopeURL === origin + '/'), Boolean);
  const registrationId = registration.registrationId;
  const binding = JSON.stringify({ id: scope, owner: randomUUID() });
  await evaluate(`caches.open('aruka-push-device-v1').then(c=>c.put('/__aruka_push_binding__',new Response(${JSON.stringify(binding)}))).then(()=>true)`);
  await client.send('Page.reload');
  await until(() => evaluate('Boolean(navigator.serviceWorker.controller)'), Boolean);
  candidate = true;
  await evaluate(`(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update();return true})()`);
  await until(() => evaluate(`navigator.serviceWorker.getRegistration().then(r=>r.waiting?.state)`), value => value === 'installed');
  await evaluate(`navigator.serviceWorker.getRegistration().then(r=>r.waiting.postMessage({type:'SKIP_WAITING'}))`);
  await until(() => evaluate(`navigator.serviceWorker.getRegistration().then(r=>!r.waiting && r.active?.state==='activated')`), Boolean);
  const query = (ids = [scope]) => evaluate(`import('/reader.js').then(m=>m.readPushReceiptDiagnostic(${JSON.stringify(ids)}))`);
  const report = await query();
  assert.equal(report.workerVersion, 'aruka-push-receipt-v1');
  assert.equal(report.binding.matchesCurrentSession, true);
  assert.equal(report.storageStatus, 'available');
  assert.equal(report.records.length, 0);
  assert.equal(await evaluate(`caches.open('aruka-push-device-v1').then(c=>c.match('/__aruka_push_binding__')).then(r=>r.text())`), binding);
  pass('same-scope update, binding preserved, active-worker handshake');

  const payload = JSON.stringify({ delivery, subscription: scope, body: 'PRIVATE_TEST_PAYLOAD' });
  await client.send('ServiceWorker.deliverPushMessage', { origin, registrationId, data: payload });
  const shown = await until(query, value => value.records.some(r => r.steps.some(s => s.stage === 'notification.show.success')));
  assert.equal(shown.records[0].correlationId, delivery);
  assert.equal(shown.records[0].steps[0].stage, 'push.received');
  assert.equal(JSON.stringify(shown).includes('PRIVATE_TEST_PAYLOAD'), false);
  assert.equal(JSON.stringify(shown).includes(scope), false);
  const notices = () => evaluate(`navigator.serviceWorker.getRegistration().then(r=>r.getNotifications()).then(n=>n.map(x=>({tag:x.tag,title:x.title,body:x.body})))`);
  assert.deepEqual(await notices(), [{ tag: 'aruka:' + delivery, title: 'Aruka', body: 'Você tem uma nova notificação.' }]);
  pass('browser push event, real showNotification, private copy and opaque correlation');

  const fire = (body, mode = '', kind = 'push', device = scope, id = delivery) => evaluate(`(async()=>{const r=await navigator.serviceWorker.getRegistration();const c=new MessageChannel();return await new Promise(resolve=>{c.port1.onmessage=e=>{c.port1.close();resolve(e.data)};r.active.postMessage(${JSON.stringify({ type: 'QA_FIRE', body, mode, kind, scope: device, delivery: id })},[c.port2])})})()`);
  await fire(payload);
  assert.equal((await notices()).filter(n => n.tag === 'aruka:' + delivery).length, 1);
  pass('existing tag deduplicates repeated delivery presentation');
  await fire(null);
  await fire('{invalid json');
  await fire(JSON.stringify({ delivery: 'invalid', subscription: scope }));
  const invalid = await query();
  assert.ok(invalid.records.some(r => r.steps.some(s => s.outcome === 'absent')));
  assert.ok(invalid.records.some(r => r.steps.some(s => s.stage === 'push.payload.error' && s.errorName === 'SyntaxError')));
  assert.ok(invalid.records.some(r => r.steps.some(s => s.stage === 'notification.show.skipped')));
  pass('absent, malformed, invalid payloads and sanitized parsing error');

  const rejected = JSON.stringify({ delivery: randomUUID(), subscription: scope });
  assert.equal((await fire(rejected, 'show-error')).failed, true);
  assert.ok((await query()).records.some(r => r.steps.some(s => s.stage === 'notification.show.error' && s.errorName === 'NotAllowedError')));
  assert.equal(JSON.stringify(await query()).includes('private error message'), false);
  pass('showNotification rejection captured independently');
  const storageDelivery = randomUUID();
  assert.equal((await fire(JSON.stringify({ delivery: storageDelivery, subscription: scope }), 'storage-error')).failed, false);
  assert.ok((await notices()).some(n => n.tag === 'aruka:' + storageDelivery));
  assert.equal((await query()).records.some(r => r.correlationId === storageDelivery), false);
  pass('storage failure does not prevent real notification; missing trace remains possible');

  const mismatched = randomUUID();
  await fire(JSON.stringify({ delivery: mismatched, subscription: otherScope }));
  assert.equal((await query()).records.some(r => r.correlationId === mismatched), false);
  assert.ok((await query([otherScope])).records.some(r => r.correlationId === mismatched && r.steps.some(s => s.bindingMatches === false)));
  assert.equal((await notices()).some(n => n.tag === 'aruka:' + mismatched), false);
  await evaluate(`caches.open('aruka-push-device-v1').then(c=>c.delete('/__aruka_push_binding__'))`);
  const missingBinding = randomUUID();
  await fire(JSON.stringify({ delivery: missingBinding, subscription: scope }));
  assert.ok((await query()).records.some(r => r.correlationId === missingBinding && r.steps.some(s => s.bindingPresent === false)));
  await evaluate(`caches.open('aruka-push-device-v1').then(c=>c.put('/__aruka_push_binding__',new Response(${JSON.stringify(binding)}))).then(()=>true)`);
  pass('missing binding, mismatched account, scoped recovery and no incorrect presentation');

  await fire(null, '', 'notificationclose');
  await fire(null, '', 'notificationclick', otherScope);
  assert.ok((await query()).records.some(r => r.kind === 'close'));
  assert.ok((await query([otherScope])).records.some(r => r.steps.some(s => s.stage === 'notification.click.skipped')));
  pass('close trace and rejected cross-binding click');

  const beforeRestart = await query();
  await client.send('ServiceWorker.stopAllWorkers');
  const afterRestart = await query();
  assert.deepEqual(afterRestart.records, beforeRestart.records);
  pass('worker stopped and restarted; persistent records recovered');

  // Insert only in this disposable QA database, to exercise actual retention.
  await evaluate(`new Promise((resolve,reject)=>{const q=indexedDB.open('aruka-push-receipts-v1',1);q.onsuccess=()=>{const db=q.result;const t=db.transaction('events','readwrite');const s=t.objectStore('events');const report=${JSON.stringify(beforeRestart.records[0])};for(let i=0;i<40;i++){s.put({key:crypto.randomUUID(),scope:${JSON.stringify(scope)},createdAt:Date.now()-i,report});}s.put({key:crypto.randomUUID(),scope:${JSON.stringify(scope)},createdAt:Date.now()-7200001,report:{...report,correlationId:${JSON.stringify(randomUUID())},timestamp:new Date(Date.now()-7200001).toISOString()}});t.oncomplete=()=>{db.close();resolve(true)};t.onerror=reject;};q.onerror=reject})`);
  const retained = await query();
  assert.equal(retained.records.length, 32);
  assert.ok(retained.records.every(r => Date.parse(r.timestamp) > Date.now() - 7200000));
  const physicalCount = await evaluate(`new Promise(resolve=>{const q=indexedDB.open('aruka-push-receipts-v1',1);q.onsuccess=()=>{const db=q.result;const req=db.transaction('events').objectStore('events').count();req.onsuccess=()=>{db.close();resolve(req.result)}}})`);
  assert.equal(physicalCount, 32);
  pass('strict global size cap and expiration pruning in real IndexedDB');

  const beforeRequests = requests.length;
  await query(); await query();
  assert.equal(requests.length, beforeRequests);
  assert.ok((await notices()).some(n => n.tag === 'aruka:' + delivery));
  pass('report retrieval causes no HTTP request and preserves existing notifications');
  console.log(JSON.stringify({ checks: checks.length, providerSends: 0, androidPhysical: false, receiptDiagnostic: 'PASS_BROWSER_QA' }));
} finally {
  client?.close();
  if (chrome) stopOwnedProcessTree(chrome);
  server.close();
  await removeQaProfileDir(profile);
}
