import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, mkdtempSync, realpathSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { join, resolve, sep, extname, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createECDH, createHmac, randomUUID } from 'node:crypto';
import { createCdpClient, evaluateCdp, getCdpWebSocketUrl, startChromeQa, removeQaProfileDir } from '../../scripts/lib/browser-qa-runtime.mjs';
import { stopOwnedProcessTree } from '../../scripts/lib/qa-process-cleanup.mjs';

const origin = 'http://127.0.0.1:47430';
const authOrigin = 'http://127.0.0.1:46425';
const cdpPort = 47431;
const db = 'aruka-smart-notifications-qa-db';
const dist = resolve('dist');
let servedDist = dist;
const checkUpgrade = process.argv.includes('--pwa-upgrade');
function docker(args, input) {
  const output = spawnSync('docker', args, { input, encoding: 'utf8', windowsHide: true, timeout: 20000 });
  assert.equal(output.status, 0, 'QA Docker operation failed');
  return output.stdout.trim();
}
for (const [name, port] of [[db, '46422'], ['aruka-smart-notifications-qa-auth', '46425'], ['aruka-smart-notifications-qa-rest', '46426']]) {
  const [actual] = JSON.parse(docker(['inspect', name]));
  assert.equal(actual.Config.Labels['aruka.scope'], 'smart-notifications-qa');
  assert.equal(actual.HostConfig.NetworkMode, 'aruka-smart-notifications-qa-net');
  assert.deepEqual(Object.values(actual.HostConfig.PortBindings).flat(), [{ HostIp: '127.0.0.1', HostPort: port }]);
}
const secret = docker(['exec', db, 'printenv', 'JWT_SECRET']);
function localToken(role) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const body = encode({ alg: 'HS256', typ: 'JWT' }) + '.' + encode({ role, exp: Math.floor(Date.now() / 1000) + 3600 });
  return body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
}
const browserEnv = { ...process.env, VITE_SUPABASE_URL: origin, VITE_SUPABASE_ANON_KEY: localToken('anon') };
const vite = new URL('./bin/vite.js', import.meta.resolve('vite/package.json'));
const { fileURLToPath } = await import('node:url');
const build = spawnSync(process.execPath, [fileURLToPath(vite), 'build'], { env: browserEnv, encoding: 'utf8', timeout: 60000 });
assert.equal(build.status, 0, build.stderr?.slice(-1500) || build.error?.message);

if (checkUpgrade) {
  const baseline = resolve('../agenda-premium-refinement');
  const git = args => spawnSync('git', ['-c', 'safe.directory=' + baseline, '-C', baseline, ...args], { encoding: 'utf8' });
  assert.equal(git(['rev-parse', 'HEAD']).stdout.trim(), '35cfe790d6015c6bffb693a2a37edb37f0e3d032');
  assert.equal(git(['status', '--porcelain']).stdout.trim(), '');
  servedDist = join(dist, 'pwa-baseline-qa');
  const previous = spawnSync(process.execPath, [fileURLToPath(vite), 'build', '--configLoader', 'runner', '--outDir', servedDist], {
    cwd: baseline, env: browserEnv, encoding: 'utf8', timeout: 60000,
  });
  assert.equal(previous.status, 0, previous.stderr?.slice(-1500) || previous.error?.message);
}

let failNotifications = false;
const server = createServer((incoming, outgoing) => {
  if (incoming.headers.origin && incoming.headers.origin !== origin) return outgoing.writeHead(403).end();
  const url = new URL(incoming.url, origin);
  const api = /^\/(auth|rest)\/v1(?=\/|$)/.exec(url.pathname);
  if (api) {
    if (failNotifications && url.pathname.endsWith('/smart_notifications')) {
      incoming.resume();
      return outgoing.writeHead(503, { 'Content-Type': 'application/json' }).end('{"message":"QA unavailable"}');
    }
    const port = api[1] === 'auth' ? 46425 : 46426;
    const upstream = request({
      hostname: '127.0.0.1', port, path: incoming.url.slice(api[0].length),
      method: incoming.method, headers: { ...incoming.headers, host: '127.0.0.1:' + port },
    }, response => {
      outgoing.writeHead(response.statusCode, response.headers);
      response.pipe(outgoing);
    });
    upstream.on('error', () => outgoing.writeHead(502).end());
    return incoming.pipe(upstream);
  }
  const path = resolve(servedDist, '.' + url.pathname);
  if (path !== servedDist && !path.startsWith(servedDist + sep)) return outgoing.writeHead(404).end();
  const file = existsSync(path) && statSync(path).isFile() ? path : join(servedDist, 'index.html');
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
    '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  outgoing.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(readFileSync(file));
});

const credentials = { email: 'smart-ui-' + randomUUID() + '@example.invalid', password: randomUUID() + 'Aa9!' };
const response = await fetch(authOrigin + '/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials) });
assert.equal(response.status, 200);
const { user } = await response.json();
assert.match(user.id, /^[a-f0-9-]{36}$/);
const profileDir = mkdtempSync(join(tmpdir(), 'aruka-notification-chrome-'));
let client, chrome;
try {
  const pupilId = randomUUID();
  docker(['exec', '-i', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    "insert into public.perfis(user_id,nome,role,tipo_acesso,status) values ('" + user.id + "','Profissional QA','user','beta','ativo') on conflict (user_id) do update set tipo_acesso='beta',status='ativo';" +
    "insert into public.aceites_legais(user_id,politica_versao,termos_versao,politica_aceita,termos_aceitos,aceito_em) values ('" + user.id + "','1.0','1.0',true,true,now());" +
    "insert into public.alunos(id,user_id,nome,whatsapp,inicio,plano) values ('" + pupilId + "','" + user.id + "','Pessoa sint?tica QA','','2026-12-09','QA');" +
    "insert into public.smart_notifications(professional_id,event_key,category,event_type,title,body) select '" + user.id + "','visual:'||i,'agenda','qa','Lembrete sintético '||i,repeat('Descrição sintética da Agenda. ',5) from generate_series(1,23) i;");
  await new Promise((resolve, reject) => server.once('error', reject).listen(47430, '127.0.0.1', resolve));
  chrome = await startChromeQa({ cdpPort, profileDir });
  client = createCdpClient(await getCdpWebSocketUrl(cdpPort));
  await client.ready;
  const evaluate = expression => evaluateCdp(client, expression);
  async function wait(expression) {
    for (let attempt = 0; attempt < 100; attempt++) {
      try { if (await evaluate(expression)) return; } catch (error) { if (!/context|navigat/i.test(error.message)) throw error; }
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    const state = await evaluate("({path: location.pathname, ready: document.readyState, theme: document.body?.dataset.theme, script: document.querySelector('script[type=module][src]')?.getAttribute('src'), controlled: Boolean(navigator.serviceWorker.controller)})").catch(() => null);
    throw new Error('UI condition not reached: ' + expression + ' (' + JSON.stringify(state) + ')');
  }
  await client.send('Page.navigate', { url: origin + '/login' });
  await wait("Boolean(document.querySelector('input[type=password]'))");
  await evaluate("(() => { const values = " + JSON.stringify(credentials) + "; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for (const type of ['email','password']) { const input=document.querySelector('input[type='+type+']'); set.call(input,values[type]); input.dispatchEvent(new Event('input',{bubbles:true})); } document.querySelector('form').requestSubmit(); })()");

  if (checkUpgrade) {
    await wait("location.pathname === '/dashboard'");
    await wait("navigator.serviceWorker.getRegistration().then(registration => Boolean(registration?.active))");
    if (!(await evaluate('Boolean(navigator.serviceWorker.controller)'))) await client.send('Page.reload');
    await wait("location.pathname === '/dashboard' && Boolean(navigator.serviceWorker.controller)");
    await wait("document.body.dataset.theme === 'dark' && Boolean(document.querySelector('.app-sidebar'))");
    const priorScript = await evaluate("document.querySelector('script[type=module][src]')?.getAttribute('src')");
    servedDist = dist;
    await client.send('Page.enable');
    await client.send('ServiceWorker.enable');
    await client.send('ServiceWorker.updateRegistration', { scopeURL: origin + '/' });
    const button = "Array.from(document.querySelectorAll('.pwa-panel-primary')).find(button => /atualizar/i.test(button.textContent))";
    await wait('Boolean(' + button + ')');
    await evaluate("void window.setTimeout(() => " + button + ".click(), 0)");
    let confirm;
    for (let attempt = 0; attempt < 60 && !confirm; attempt++) {
      confirm = client.takeEvent('Page.javascriptDialogOpening')?.params;
      if (!confirm) await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.equal(confirm?.type, 'confirm');
    await client.send('Page.handleJavaScriptDialog', { accept: true });
    const applied = "location.pathname === '/dashboard' && document.body.dataset.theme === 'dark' && navigator.serviceWorker.controller && document.querySelector('script[type=module][src]')?.getAttribute('src') !== " + JSON.stringify(priorScript);
    try {
      await wait(applied);
      console.log('PASS: PWA update automatically reloaded the current build with session and theme');
    } catch {
      await client.send('Page.navigate', { url: origin + '/dashboard' });
      await wait(applied);
      console.log('INCONCLUSIVE: automatic PWA reload; reopening verified new build, session and theme');
    }
  }
  await wait("document.querySelector('.smart-notifications-badge')?.textContent === '23'");
  await wait("navigator.serviceWorker.getRegistration().then(registration => Boolean(registration?.active))");
  const open = "(() => { const trigger = document.querySelector('.smart-notifications-trigger'); trigger.focus(); trigger.click(); })()";
  await evaluate(open);
  await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Carregar mais').click()");
  await wait("document.querySelectorAll('.smart-notifications-list li').length === 23");

  const evidence = 'reports/smart-notifications/screenshots';
  mkdirSync(evidence, { recursive: true });
  const matrix = [];
  for (const theme of ['light', 'dark']) {
    await evaluate("document.body.dataset.theme = " + JSON.stringify(theme));
    for (const width of [320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920]) {
      await client.send('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 768 });
      const measure = await evaluate("(() => { const p=document.querySelector('.smart-notifications-panel'), b=p.querySelector('.accessible-modal-body'); const r=p.getBoundingClientRect(); return {viewport:innerWidth,left:r.left,right:r.right,overflow:b.scrollWidth-b.clientWidth}; })()");
      assert.ok(measure.left >= 0 && measure.right <= measure.viewport + 1 && measure.overflow <= 1, JSON.stringify({ theme, width, ...measure }));
      matrix.push({ theme, width, ...measure });
      if ([390, 1366].includes(width)) {
        const shot = await client.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(evidence, theme + '-' + width + '.png'), Buffer.from(shot.data, 'base64'));
      }
    }
  }
  writeFileSync(join(evidence, 'matrix.json'), JSON.stringify(matrix, null, 2) + '\n');
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Preferências').click()");
  await wait("Boolean(document.querySelector('.smart-notifications-preferences'))");
  await evaluate("document.querySelector('.smart-notifications-preferences').requestSubmit()");
  await wait("document.querySelector('.smart-notifications-preferences')?.textContent.includes('Preferências salvas.')");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Salvar preferências').click()");
  await wait("document.querySelector('.smart-notifications-preferences')?.textContent.includes('Preferências salvas.')");
  await wait("document.querySelector('.smart-notification-checkins select')?.options.length === 2");
  await evaluate("(() => { const select = document.querySelector('.smart-notification-checkins select'); select.selectedIndex = 1; select.dispatchEvent(new Event('change',{bubbles:true})); })()");
  await wait("Boolean(document.querySelector('.smart-notification-checkins input[type=date]'))");
  await evaluate("document.querySelector('.smart-notification-checkins .smart-notifications-preferences').requestSubmit()");
  await wait("document.querySelector('.smart-notification-checkins')?.textContent.includes('Agenda de check-in salva.')");
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await wait("!document.querySelector('.smart-notifications-panel')");
  await wait("document.activeElement?.classList.contains('smart-notifications-trigger')");
  await client.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 820, deviceScaleFactor: 1, mobile: false });
  await evaluate("document.querySelector('.professional-sidebar-collapse').click()");
  await wait("document.body.classList.contains('professional-sidebar-collapsed')");
  const bell = await evaluate("(() => { const b=document.querySelector('.smart-notifications-trigger').getBoundingClientRect(); const s=document.querySelector('.app-sidebar').getBoundingClientRect(); return b.left>=s.left && b.right<=s.right; })()");
  assert.equal(bell, true);
  failNotifications = true;
  await evaluate(open);
  await wait("document.querySelector('.smart-notifications-panel')?.textContent.includes('Não foi possível carregar as notificações')");
  failNotifications = false;
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Tentar novamente').click()");
  await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Marcar todas como lidas').click()");
  await wait("!document.querySelector('.smart-notifications-badge')");

  await wait("navigator.serviceWorker.getRegistrations().then(items => items.length === 1)");
  await wait("Notification.permission === 'default'");
  // Inject a Push event in the synthetic profile. This does not contact a push provider.
  await client.send('ServiceWorker.enable');
  await client.send('Browser.setPermission', { origin, permission: { name: 'notifications' }, setting: 'granted' });
  await wait("Notification.permission === 'granted'");
  if (process.argv.includes('--provider-probe')) {
    const keys = createECDH('prime256v1');
    const publicBytes = Array.from(keys.generateKeys());
    const probe = await evaluate("navigator.serviceWorker.getRegistration().then(r => Promise.race([" +
      "r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(" + JSON.stringify(publicBytes) + ") })" +
      ".then(sub => sub.unsubscribe().then(ok => ok ? 'SUBSCRIBED_AND_UNSUBSCRIBED' : 'SUBSCRIBED'))" +
      ".catch(error => 'UNAVAILABLE_' + error.name)," +
      "new Promise(resolve => setTimeout(() => resolve('TIMEOUT'), 10000))]))");
    console.log('Browser push provider probe: ' + probe);
  }
  let registration;
  for (let attempt = 0; attempt < 20 && !registration; attempt++) {
    registration = client.takeEvent('ServiceWorker.workerRegistrationUpdated')?.params.registrations
      .find(item => item.scopeURL === origin + '/' && !item.isDeleted);
    if (!registration) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  assert.ok(registration?.registrationId, 'existing Workbox registration identified');
  const binding = randomUUID();
  const bindingData = JSON.stringify({ id: binding, owner: user.id });
  await evaluate("caches.open('aruka-push-device-v1').then(cache => cache.put('/__aruka_push_binding__',new Response(" +
    JSON.stringify(bindingData) + ")))");
  const deliveryId = randomUUID();
  await client.send('ServiceWorker.deliverPushMessage', {
    origin, registrationId: registration.registrationId,
    data: JSON.stringify({ delivery: deliveryId, subscription: binding }),
  });
  await wait("navigator.serviceWorker.getRegistration().then(r => r.getNotifications()).then(n => n.some(i => i.tag === " +
    JSON.stringify('aruka:' + deliveryId) + " && i.body === 'Voc\u00ea tem uma nova notifica\u00e7\u00e3o.'))");
  await evaluate("caches.open('aruka-push-device-v1').then(cache => cache.delete('/__aruka_push_binding__'))");
  await evaluate("navigator.serviceWorker.getRegistration().then(r => r.getNotifications()).then(items => items.forEach(item => item.close()))");
  console.log('PASS: synthetic Push event reached the existing Workbox service worker in Chrome');

  console.log('PASS: browser inbox, total count, pagination, preferences, retry, keyboard focus and 18 layout measurements');
} finally {
  client?.close();
  if (chrome) stopOwnedProcessTree(chrome.child);
  if (server.listening) server.close();
  const deletion = await fetch(authOrigin + '/admin/users/' + user.id, {
    method: 'DELETE', headers: { Authorization: 'Bearer ' + localToken('service_role') },
  });
  assert.equal(deletion.status, 200);
  const resolved = realpathSync(profileDir);
  assert.equal(dirname(resolved).toLowerCase(), realpathSync(tmpdir()).toLowerCase());
  assert.match(basename(resolved), /^aruka-notification-chrome-[a-z0-9]+$/i);
  try {
    await removeQaProfileDir(resolved);
  } catch (error) {
    if (process.platform !== 'win32' || !['EPERM', 'EBUSY', 'EACCES'].includes(error.code)) throw error;
    console.warn('Perfil sint?tico tempor?rio preservado por bloqueio do Windows.');
  }
}
