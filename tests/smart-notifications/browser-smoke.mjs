import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, mkdtempSync, realpathSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { join, resolve, sep, extname, dirname, basename } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { createECDH, createHash, createHmac, randomUUID } from 'node:crypto';
import { createCdpClient, evaluateCdp, getCdpWebSocketUrl, startChromeQa, removeQaProfileDir } from '../../scripts/lib/browser-qa-runtime.mjs';
import { stopOwnedProcessTree } from '../../scripts/lib/qa-process-cleanup.mjs';

const origin = 'http://127.0.0.1:47430';
const authOrigin = 'http://127.0.0.1:46425';
const cdpPort = 47431;
const db = 'aruka-smart-notifications-qa-db';
const dist = resolve('dist');
let servedDist = dist;
const recoveryFromBaseline = process.argv.includes('--pwa-recovery-baseline');
const testRecovery = recoveryFromBaseline || process.argv.includes('--pwa-recovery');
const checkUpgrade = testRecovery || process.argv.includes('--pwa-upgrade');
const upgradeOnly = checkUpgrade && process.argv.includes('--upgrade-only');
const traceWorker = checkUpgrade && process.argv.includes('--trace-worker');
const nativeUpdate = process.argv.includes('--native-update');
const singleClient = process.argv.includes('--single-client');
const verifyInterfaces = process.argv.includes('--final-interfaces');
const g9Visual = process.argv.includes('--g9-visual');
const scopeVisual = process.argv.includes('--scope-visual');
const quietHours = process.argv.includes('--quiet-hours');
const receiptDiagnostic = process.argv.includes('--receipt-diagnostic');
const backgroundIdle = process.argv.includes('--background-idle') || receiptDiagnostic;
const enrollmentDiagnostic = process.argv.includes('--enrollment-diagnostic');
const headed = process.argv.includes('--headed');
const traceLabel = process.argv.find(arg => arg.startsWith('--trace-label='))?.split('=')[1];
const expectedIndex = process.argv.find(arg => arg.startsWith('--candidate-index-sha256='))?.split('=')[1];
if (traceLabel) assert.match(traceLabel, /^[a-z0-9-]+$/);
if (expectedIndex) assert.match(expectedIndex, /^[a-f0-9]{64}$/);
assert.ok(!g9Visual || verifyInterfaces, 'G9 captures require --final-interfaces');
const upgradeRequests = [];
const digest = contents => createHash('sha256').update(contents).digest('hex');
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
const qaVapid = backgroundIdle ? createECDH('prime256v1').generateKeys() : null;
if (qaVapid) browserEnv.VITE_WEB_PUSH_VAPID_PUBLIC_KEY = qaVapid.toString('base64url');
const vite = new URL('./bin/vite.js', import.meta.resolve('vite/package.json'));
const { fileURLToPath } = await import('node:url');
if (!expectedIndex) {
  const build = spawnSync(process.execPath, [fileURLToPath(vite), 'build'], { env: browserEnv, encoding: 'utf8', timeout: 60000 });
  assert.equal(build.status, 0, build.stderr?.slice(-1500) || build.error?.message);
}
const candidateIndex = readFileSync(join(dist, 'index.html'));
const candidateEntry = candidateIndex.toString().match(/<script type="module"[^>]*src="([^"]+)"/)?.[1];
assert.match(candidateEntry, /^\/assets\/[^/]+\.js$/);
const candidateBuild = {
  indexSha256: digest(candidateIndex),
  entry: candidateEntry,
  entrySha256: digest(readFileSync(join(dist, candidateEntry.slice(1)))),
  serviceWorkerSha256: digest(readFileSync(join(dist, 'sw.js'))),
};
if (expectedIndex) assert.equal(candidateBuild.indexSha256, expectedIndex);

if (checkUpgrade) {
  const stagedCandidate = testRecovery && !recoveryFromBaseline;
  const baseline = stagedCandidate ? process.cwd() : resolve('../agenda-premium-refinement');
  const git = args => spawnSync('git', ['-c', 'safe.directory=' + baseline, '-C', baseline, ...args], { encoding: 'utf8' });
  if (!stagedCandidate) {
    assert.equal(git(['rev-parse', 'HEAD']).stdout.trim(), '35cfe790d6015c6bffb693a2a37edb37f0e3d032');
    assert.equal(git(['status', '--porcelain']).stdout.trim(), '');
  }
  servedDist = join(dist, 'pwa-baseline-qa');
  const stagedEnv = stagedCandidate
    ? { ...browserEnv, VITE_WEB_PUSH_VAPID_PUBLIC_KEY: createECDH('prime256v1').generateKeys().toString('base64url') }
    : browserEnv;
  const previous = spawnSync(process.execPath, [fileURLToPath(vite), 'build', '--configLoader', 'runner', '--outDir', servedDist, '--emptyOutDir'], {
    cwd: baseline, env: stagedEnv, encoding: 'utf8', timeout: 60000,
  });
  assert.equal(previous.status, 0, previous.stderr?.slice(-1500) || previous.error?.message);
}

let failNotifications = false;
let passwordSignins = 0;
let protectedRequests = 0;
let logoutCalls = 0;
const server = createServer((incoming, outgoing) => {
  if (incoming.headers.origin && incoming.headers.origin !== origin) return outgoing.writeHead(403).end();
  const url = new URL(incoming.url, origin);
  const api = /^\/(auth|rest)\/v1(?=\/|$)/.exec(url.pathname);
  if (api) {
    if (api[1] === 'rest') protectedRequests++;
    if (url.pathname === '/auth/v1/logout') logoutCalls++;
    if (failNotifications && url.pathname.endsWith('/smart_notifications')) {
      incoming.resume();
      return outgoing.writeHead(503, { 'Content-Type': 'application/json' }).end('{"message":"QA unavailable"}');
    }
    const port = api[1] === 'auth' ? 46425 : 46426;
    if (url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') passwordSignins++;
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
  let body = readFileSync(file);
  if (traceWorker && servedDist === dist && url.pathname === '/aruka-push.js') {
    body = Buffer.concat([body, Buffer.from(`
      self.addEventListener('message', event => {
        if (event.data?.type !== 'SKIP_WAITING') return;
        const activation = self.skipWaiting().then(() => 'resolved', error => error.name);
        event.waitUntil((async () => {
          const cache = await caches.open('aruka-qa-worker-trace');
          await cache.put('/__qa_message__', new Response('received'));
          await cache.put('/__qa_skip_waiting__', new Response(await activation));
        })());
      });
    `)]);
  }
  if (checkUpgrade && (['/sw.js', '/index.html', '/dashboard', '/aruka-push.js'].includes(url.pathname) || path !== file && url.pathname.startsWith('/assets/'))) {
    upgradeRequests.push({ build: servedDist === dist ? 'candidate' : 'baseline', path: url.pathname, file: basename(file), sha256: digest(body) });
  }
  outgoing.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
});

const credentials = { email: 'smart-ui-' + randomUUID() + '@example.invalid', password: randomUUID() + 'Aa9!' };
const response = await fetch(authOrigin + '/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials) });
assert.equal(response.status, 200);
const signupSession = await response.json();
const { user } = signupSession;
assert.match(user.id, /^[a-f0-9-]{36}$/);
const profileDir = mkdtempSync(join(tmpdir(), 'aruka-notification-chrome-'));
let client, secondTab, chrome;
async function closeChromeTab(targetUrl) {
  const targetId = new URL(targetUrl).pathname.split('/').pop();
  const closed = await fetch(`http://127.0.0.1:${cdpPort}/json/close/${targetId}`);
  assert.ok(closed.ok, 'the Chrome tab closed');
}

async function verifyQuietHours({ client, evaluate, wait, pupilId, userId }) {
  const directory = 'reports/smart-notifications/screenshots/g14r1';
  const root = '.smart-quiet-times';
  const saveButton = '.smart-notifications-preferences button[type=submit]';
  const evidence = [];
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const control = (label, part) => root + ' select[aria-label="' + part + ' de ' + label + '"]';
  const currentTimes = `[...document.querySelectorAll('${root} select')].map(control => control.value).join(':')`;
  const change = (selector, value, type = 'HTMLSelectElement', event = 'change') => evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    Object.getOwnPropertyDescriptor(${type}.prototype, 'value').set.call(field, ${JSON.stringify(value)});
    field.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true }));
  })()`);
  const visit = path => client.send('Page.navigate', { url: origin + path });
  const sql = query => docker(['exec', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-Atc', query]);
  const stored = () => sql(`select quiet_start, quiet_end from public.smart_notification_preferences where professional_id='${userId}'`);
  sql(`insert into public.smart_notification_preferences(professional_id,quiet_start,quiet_end)
    values ('${userId}','22:00','08:00');`);

  async function openPreferences() {
    await wait("document.querySelector('.smart-notifications-badge')?.textContent === '23'");
    await click('.smart-notifications-trigger');
    await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
    await click('button[aria-label=Preferências]');
    await wait(`document.querySelectorAll('${root} select').length === 4`);
  }

  async function desktopKey(key, windowsVirtualKeyCode) {
    for (const type of ['keyDown', 'keyUp']) {
      await client.send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode });
    }
  }

  async function measure(width, height, theme) {
    await evaluate(`document.querySelector('${root}').scrollIntoView({block:'center'})`);
    const metrics = await evaluate(`(() => {
      const root = document.querySelector('${root}');
      const body = root.closest('.accessible-modal-body');
      const box = element => {
        const {left,top,right,bottom,width,height} = element.getBoundingClientRect();
        return {left,top,right,bottom,width,height};
      };
      const panel = box(body);
      const viewport = window.visualViewport;
      const selects = [...root.querySelectorAll('select')];
      return {
        viewport: {width:viewport.width,height:viewport.height},
        area: {left:Math.max(viewport.offsetLeft, panel.left), top:Math.max(viewport.offsetTop, panel.top),
          right:Math.min(viewport.offsetLeft + viewport.width, panel.right),
          bottom:Math.min(viewport.offsetTop + viewport.height, panel.bottom)},
        controls: selects.map(select => ({label:select.getAttribute('aria-label'), ...box(select)})),
        save: box(document.querySelector('${saveButton}')),
        overflow: Math.max(root.scrollWidth-root.clientWidth, body.scrollWidth-body.clientWidth),
      };
    })()`);
    const fits = box => box.left >= metrics.area.left - 1 && box.right <= metrics.area.right + 1
      && box.top >= metrics.area.top - 1 && box.bottom <= metrics.area.bottom + 1;
    const record = { width, height, theme, ...metrics };
    assert.ok(metrics.overflow <= 1 && fits(metrics.save), JSON.stringify(record));
    assert.ok(metrics.controls.every(box => box.width >= 44 && box.height >= 44 && fits(box)), JSON.stringify(record));
    const [startHour, startMinute, endHour, endMinute] = metrics.controls;
    assert.ok(startHour.right <= startMinute.left && endHour.right <= endMinute.left, 'hours and minutes are side by side');
    assert.equal(startHour.top, startMinute.top);
    assert.equal(endHour.top, endMinute.top);
    assert.ok(startHour.bottom <= endHour.top && startMinute.bottom <= endMinute.top, 'groups do not overlap');
    if ([320, 390, 1366].includes(width)) {
      const filename = `quiet-hours-${theme}-${width}.png`;
      const bytes = Buffer.from((await client.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
      writeFileSync(join(directory, filename), bytes);
      Object.assign(record, { filename, sha256: digest(bytes) });
    }
    evidence.push(record);
  }

  mkdirSync(directory, { recursive: true });
  await openPreferences();
  assert.equal(await evaluate(currentTimes), '22:00:08:00');
  assert.equal(await evaluate(`document.querySelectorAll('${root} input').length`), 0);
  const values = count => Array.from({ length: count }, (_, number) => String(number).padStart(2, '0'));
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('${root} select')].map(select =>
    [...select.options].filter(option => !option.disabled).map(option => option.value))`),
  [values(24), values(60), values(24), values(60)]);
  for (const [width, height] of [[320, 568], [360, 640], [390, 720], [412, 820], [768, 820], [1366, 820]]) {
    await client.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
    for (const theme of ['light', 'dark']) {
      await evaluate('document.body.dataset.theme=' + JSON.stringify(theme));
      await measure(width, height, theme);
    }
  }

  const startHour = control('início', 'Hora');
  const startMinute = control('início', 'Minutos');
  const endHour = control('fim', 'Hora');
  const endMinute = control('fim', 'Minutos');
  const nativePicker = await client.send('Runtime.evaluate', {
    expression: `(() => {
      const select = document.querySelector(${JSON.stringify(startHour)});
      select.focus();
      select.showPicker();
      return select.matches(':open');
    })()`,
    returnByValue: true,
    userGesture: true,
  });
  assert.equal(nativePicker.result.value, true, 'Chrome opened its native select list');
  await desktopKey('Escape', 27);
  await wait(`!document.querySelector(${JSON.stringify(startHour)})?.matches(':open') && ${currentTimes} === '22:00:08:00'`);
  await evaluate(`document.querySelector(${JSON.stringify(startHour)}).focus()`);
  await desktopKey('Tab', 9);
  await wait(`document.activeElement?.matches(${JSON.stringify(startMinute)})`);
  await desktopKey('Tab', 9);
  await wait(`document.activeElement?.matches(${JSON.stringify(endHour)})`);
  assert.equal(await evaluate(currentTimes), '22:00:08:00', 'focus and exit without selecting preserve selections');
  await desktopKey('ArrowDown', 40);
  await wait(`document.activeElement?.matches(${JSON.stringify(endHour)}) && ${currentTimes} === '22:00:09:00'`);
  assert.ok(await evaluate("getComputedStyle(document.activeElement).outlineStyle !== 'none'"));
  await change(startHour, '00');
  await wait(`${currentTimes} === '00:00:09:00'`);
  await change(endMinute, '59');
  await wait(`${currentTimes} === '00:00:09:59'`);
  await change(endHour, '23');
  await wait(`${currentTimes} === '00:00:23:59'`);
  assert.equal(stored(), '22:00:00|08:00:00', 'choosing times updates only the form');
  await click('.smart-notifications-panel .accessible-modal-close');
  await wait("!document.querySelector('.smart-notifications-panel')");
  await openPreferences();
  assert.equal(await evaluate(currentTimes), '22:00:08:00', 'closing preferences discards unsaved choices');

  await change(startMinute, '07');
  await wait(`${currentTimes} === '22:07:08:00'`);
  await click(saveButton);
  await wait("document.querySelector('.smart-notifications-preferences [role=status]')?.textContent === 'Preferências salvas.'");
  assert.equal(stored(), '22:07:00|08:00:00');
  await client.send('Page.reload');
  await openPreferences();
  assert.equal(await evaluate(currentTimes), '22:07:08:00');
  assert.equal(passwordSignins, 1);
  await wait("document.querySelector('.smart-notification-checkins select')?.options.length === 2");
  await change('.smart-notification-checkins select', pupilId);
  await wait("document.querySelector('.smart-notification-checkins legend')?.textContent === 'Check-in periódico às 9h'");

  await visit('/agenda');
  await wait("Boolean(document.querySelector('.agenda-new-button'))");
  await click('.agenda-new-button');
  const form = '#agenda-form';
  const title = 'G14.R.1 Agenda sintética';
  const picker = (part, label) => `${form} select[aria-label="${part} de ${label}"]`;
  const agendaTime = `[...document.querySelectorAll('${form} .agenda-time-picker select')].map(control => control.value).join(':')`;
  const appointment = ` from public.agenda_compromissos where profissional_id='${userId}' and titulo='${title}'`;
  const agendaStored = () => sql(`select to_char(inicio at time zone 'America/Sao_Paulo', 'HH24:MI'),
    to_char(fim at time zone 'America/Sao_Paulo', 'HH24:MI')` + appointment);
  await wait(`${agendaTime} === '09:00:10:00'`);
  await change(`${form} input[placeholder^="Ex.:"]`, title, 'HTMLInputElement', 'input');
  await change(`${form} select:has(option[value=pessoal])`, 'pessoal');
  await change(picker('Minutos', 'início'), '13');
  await wait(`${agendaTime} === '09:13:10:13'`);
  await click('button[form=agenda-form][type=submit]');
  await wait(`!document.querySelector('${form}')`);
  assert.equal(agendaStored(), '09:13|10:13');
  const appointmentId = sql('select id' + appointment);
  assert.match(appointmentId, /^[a-f0-9-]{36}$/);
  await visit('/agenda?compromisso=' + appointmentId);
  await wait("Boolean(document.querySelector('.agenda-details-modal'))");
  await evaluate("Array.from(document.querySelectorAll('.agenda-details-modal button')).find(button => button.textContent.trim() === 'Editar ou remarcar').click()");
  await wait(`${agendaTime} === '09:13:10:13'`);
  await change(picker('Minutos', 'término'), '29');
  await wait(`${agendaTime} === '09:13:10:29'`);
  await click('button[form=agenda-form][type=submit]');
  await wait(`!document.querySelector('${form}')`);
  assert.equal(agendaStored(), '09:13|10:29');

  writeFileSync(join(directory, 'inventory.json'), JSON.stringify({ candidateBuild, evidence }, null, 2) + '\n');
  console.log('PASS: quiet-hours options, keyboard, draft, discard, save, reload, session, check-in, Agenda create/edit and ' + evidence.length + ' viewport checks');
}

async function verifyScopeVisual({ client, evaluate, wait, pupilId, userId }) {
  const directory = 'reports/smart-notifications/screenshots/g10r';
  mkdirSync(directory, { recursive: true });
  const captures = [];
  const panel = '.smart-notifications-panel';
  const checkins = '.smart-notification-checkins';
  const details = '.aluno-details';
  const absentControls = "!document.querySelector('[data-monitoring-kind], [data-testid=student-monitoring-schedule]')";

  async function capture(scenario, container, focus = container, touchTarget) {
    for (const width of [320, 390, 1366]) {
      await client.send('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 768 });
      if (scenario === 'detalhes-aluno') {
        await wait(width < 768
          ? "Boolean(document.querySelector('.aluno-details-sheet .aluno-details'))"
          : "Boolean(document.querySelector('.aluno-details')) && !document.querySelector('.aluno-details-sheet')");
      }
      for (const theme of ['light', 'dark']) {
        await evaluate('document.body.dataset.theme = ' + JSON.stringify(theme));
        const metrics = await evaluate(`(() => {
          const root = document.querySelector(${JSON.stringify(container)});
          const item = document.querySelector(${JSON.stringify(focus)});
          const target = ${touchTarget ? 'document.querySelector(' + JSON.stringify(touchTarget) + ')' : 'null'};
          item.scrollIntoView({ block: 'start' });
          const bounds = root.getBoundingClientRect();
          const scroller = root.querySelector('.accessible-modal-body') ?? root;
          return {
            width: innerWidth, left: bounds.left, right: bounds.right,
            overflow: Math.max(scroller.scrollWidth - scroller.clientWidth, item.scrollWidth - item.clientWidth),
            targetHeight: target?.getBoundingClientRect().height ?? null,
            scopeClear: ${absentControls}
          };
        })()`);
        assert.equal(metrics.width, width);
        assert.ok(metrics.left >= -1 && metrics.right <= width + 1 && metrics.overflow <= 1, JSON.stringify({ scenario, width, theme, metrics }));
        assert.equal(metrics.scopeClear, true);
        if (touchTarget) assert.ok(metrics.targetHeight >= 40, JSON.stringify({ scenario, width, theme, metrics }));
        const filename = `${scenario}-${theme}-${width}.png`;
        const screenshot = Buffer.from((await client.send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
        writeFileSync(join(directory, filename), screenshot);
        captures.push({ scenario, theme, filename, sha256: digest(screenshot), ...metrics });
      }
    }
  }

  await wait("document.querySelector('.smart-notifications-badge')?.textContent === '23'");
  await evaluate("document.querySelector('.smart-notifications-trigger').click()");
  await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
  await capture('central', panel);
  await evaluate("document.querySelector('button[aria-label=Preferências]').click()");
  await wait("document.querySelector('.smart-notification-devices h3')?.textContent === 'Dispositivos'");
  for (const label of ['Agenda', 'Financeiro', 'Acompanhamento', 'Horário de silêncio']) {
    await wait("Array.from(document.querySelectorAll('.smart-notifications-preferences legend')).some(item => item.textContent === " + JSON.stringify(label) + ")");
  }
  await capture('preferencias', panel, panel + ' form.smart-notifications-preferences');
  await wait("document.querySelector('.smart-notification-checkins select')?.options.length === 2");
  await evaluate(`(() => {
    const form = document.querySelector('${checkins} form');
    const input = form.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'Pessoa');
    input.dispatchEvent(new Event('input', { bubbles: true }));
    form.requestSubmit();
  })()`);
  await wait("document.querySelector('.smart-notification-checkins select')?.options.length === 2");
  await evaluate(`(() => {
    const select = document.querySelector('${checkins} select');
    select.value = ${JSON.stringify(pupilId)};
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await wait("document.querySelector('.smart-notification-checkins legend')?.textContent === 'Check-in periódico às 9h'");
  await evaluate("document.querySelector('.smart-notification-checkins select').focus()");
  await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await wait("document.activeElement?.matches('.smart-notification-checkins input[type=date]')");
  await evaluate(`(() => {
    const frequency = document.querySelector('${checkins} input[type=number]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(frequency, '14');
    frequency.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await evaluate("document.querySelector('.smart-notification-checkins .smart-notifications-preferences').requestSubmit()");
  await wait("document.querySelector('.smart-notification-checkins [role=status]')?.textContent === 'Agenda de check-in salva.'");
  assert.equal(docker(['exec', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atc',
    "select every_days, enabled, start_on is not null from public.smart_checkin_schedules where professional_id='" + userId + "' and aluno_id='" + pupilId + "'"]), '14|t|t');
  await capture('acompanhamento', panel, checkins, checkins + ' button.btn-primary');

  await client.send('Page.navigate', { url: origin + '/alunos?alunoId=' + pupilId });
  await wait("Boolean(document.querySelector('.aluno-details [data-testid=aluno-details-observacoes]'))");
  assert.equal(await evaluate("new URLSearchParams(location.search).get('alunoId')"), pupilId);
  await capture('detalhes-aluno', details, details + ' [data-testid=aluno-details-observacoes]');
  writeFileSync(join(directory, 'inventory.json'), JSON.stringify({ candidateBuild, captures }, null, 2) + '\n');
  console.log('PASS: scope UI, check-in persistence and student deep link; ' + captures.length + ' new Light/Dark captures');
}

async function verifyG9Visual({ client, evaluate, wait, pupilId }) {
  const directory = 'reports/smart-notifications/screenshots/g9-final';
  mkdirSync(directory, { recursive: true });
  const captures = [];
  async function capture(scenario, measure) {
    for (const width of [320, 390, 1366]) {
      await client.send('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 768 });
      for (const theme of ['light', 'dark']) {
        await evaluate('document.body.dataset.theme = ' + JSON.stringify(theme));
        const metrics = await measure(width, theme);
        const filename = scenario + '-' + theme + '-' + width + '.png';
        const shot = await client.send('Page.captureScreenshot', { format: 'png' });
        const bytes = Buffer.from(shot.data, 'base64');
        writeFileSync(join(directory, filename), bytes);
        captures.push({ scenario, theme, width, filename, sha256: digest(bytes), ...metrics });
      }
    }
  }

  const openInbox = "document.querySelector('.smart-notifications-trigger').click()";
  const openPreferences = "document.querySelector('button[aria-label=Preferências]').click()";
  const selectStudent = `(() => {
    const select = document.querySelector('.smart-notification-checkins select');
    select.value = ${JSON.stringify(pupilId)};
    select.dispatchEvent(new Event('change', { bubbles: true }));
  })()`;
  const review = '[data-monitoring-kind=workout_review]';
  const assessment = '[data-monitoring-kind=physical_assessment]';
  const selectMonitoringStudent = async () => {
    await evaluate(openPreferences);
    await wait("document.querySelector('.smart-notification-checkins select')?.options.length === 2");
    await evaluate(selectStudent);
    await wait("document.querySelectorAll('.smart-monitoring-form').length === 2");
  };

  await wait("document.querySelector('.smart-notifications-badge')?.textContent === '23'");
  await evaluate(openInbox);
  await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
  await wait("document.activeElement?.classList.contains('accessible-modal-close')");
  await capture('central', async () => {
    const metrics = await evaluate(`(() => {
      const panel = document.querySelector('.smart-notifications-panel');
      const body = panel.querySelector('.accessible-modal-body');
      body.scrollTop = 0;
      return {
        titleLinked: Boolean(document.getElementById(panel.getAttribute('aria-labelledby'))),
        unreadBadge: document.querySelector('.smart-notifications-badge').textContent,
        semanticTones: [...new Set([...body.querySelectorAll('li[data-tone]')].map(card => card.dataset.tone))].sort(),
        compactFilters: Boolean(body.querySelector('.smart-notifications-filters button[aria-pressed]')),
        labeledActions: [...body.querySelectorAll('.smart-notifications-actions .smart-notifications-icon-action')].every(button => Boolean(button.getAttribute('aria-label'))),
        horizontalOverflow: body.scrollWidth - body.clientWidth,
        lockedScrolling: getComputedStyle(document.documentElement).overflow === 'hidden' && getComputedStyle(body).overflowY === 'auto',
      };
    })()`);
    assert.equal(metrics.unreadBadge, '23');
    assert.ok(metrics.titleLinked && metrics.compactFilters && metrics.labeledActions && metrics.lockedScrolling);
    assert.ok(metrics.semanticTones.length >= 4);
    assert.equal(metrics.horizontalOverflow, 0);
    return metrics;
  });

  async function measureMonitoring() {
    const result = await evaluate(`(() => {
      const box = document.querySelector('.smart-monitoring-schedules');
      box.scrollIntoView({ block: 'center' });
      const actions = [...box.querySelectorAll('.smart-monitoring-action')];
      return {
        height: Math.round(box.getBoundingClientRect().height),
        horizontalOverflow: box.scrollWidth - box.clientWidth,
        actions: actions.map(button => {
          const bounds = button.getBoundingClientRect();
          return { label: button.getAttribute('aria-label'), width: bounds.width, height: bounds.height, disabled: button.disabled };
        }),
        actionsOnDateLine: [...box.querySelectorAll('.smart-monitoring-controls')].every(row =>
          Math.abs(row.querySelector('input').getBoundingClientRect().top - row.querySelector('button').getBoundingClientRect().top) < 1),
      };
    })()`);
    assert.equal(result.horizontalOverflow, 0);
    assert.equal(result.actions.length, 3);
    assert.ok(result.actions.every(action => action.label && action.width >= 44 && action.height >= 44));
    assert.ok(result.actionsOnDateLine);
    assert.deepEqual(result.actions.map(action => action.disabled), [true, false, true]);
    return result;
  }

  await selectMonitoringStudent();
  assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-agenda-lead]')].map(row =>
    [row.querySelector('input').value, row.querySelector('select').value])`), [['48', 'hours'], ['24', 'hours'], ['2', 'hours']]);
  const monitoringDate = await evaluate(`(() => {
    const input = document.querySelector('${review} input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, input.min);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return input.min;
  })()`);
  await wait(`!document.querySelector('${review} button[type=submit]').disabled`);
  await evaluate(`document.querySelector('${review} button[type=submit]').click()`);
  await wait(`document.querySelector('${review} button[type=button]') && document.querySelector('${review} [role=status]').textContent === 'Data programada.'`);
  await evaluate(`document.querySelector('${review} button[type=button]').click()`);
  await wait("document.activeElement?.dataset.testid === 'monitoring-remove-confirmation-cancel'");
  assert.ok(await evaluate(`(() => {
    const cancel = document.activeElement;
    const { x, y, width, height } = cancel.getBoundingClientRect();
    return cancel.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })()`), 'confirmation remains above the preferences modal');
  await evaluate("document.querySelector('[data-testid=monitoring-remove-confirmation-cancel]').click()");
  await wait(`!document.querySelector('[data-testid=monitoring-remove-confirmation-dialog]')
    && document.querySelector('${review} input').value === ${JSON.stringify(monitoringDate)}`);
  await capture('monitoring-preferences', measureMonitoring);
  await evaluate("Array.from(document.querySelectorAll('button')).find(button => button.textContent === 'Voltar às notificações').click()");
  await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
  await evaluate("Array.from(document.querySelectorAll('.smart-notifications-context')).find(button => button.textContent.trim() === 'Ver aluno').click()");
  await wait(`location.pathname === '/alunos' && new URLSearchParams(location.search).get('alunoId') === ${JSON.stringify(pupilId)}
    && document.querySelector('${review} input')?.value === ${JSON.stringify(monitoringDate)}
    && document.querySelector('${assessment} input')?.value === ''`);
  const detailColors = `(() => {
      const edit = document.querySelector('[data-testid=aluno-details-edit]');
      const observations = document.querySelector('[data-testid=aluno-details-observacoes] p');
      const probe = document.createElement('span');
      probe.style.backgroundColor = 'var(--professional-accent)';
      probe.style.color = 'var(--professional-muted)';
      observations.append(probe);
      const colors = {
        edit: getComputedStyle(edit).backgroundColor,
        observations: getComputedStyle(observations).color,
        accentToken: getComputedStyle(probe).backgroundColor,
        mutedToken: getComputedStyle(probe).color,
      };
      probe.remove();
      return colors;
    })()`;
  await capture('monitoring-student', async (_width, theme) => {
    await wait(`document.querySelector('${review} input')?.value === ${JSON.stringify(monitoringDate)}`);
    if (theme === 'dark') {
      await wait(`(() => {
        const colors = ${detailColors};
        return colors.edit === colors.accentToken && colors.observations === colors.mutedToken;
      })()`);
    }
    return { ...await measureMonitoring(), ...await evaluate(detailColors) };
  });
  await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 820, deviceScaleFactor: 1, mobile: true });
  await wait(`document.querySelector('.aluno-details-sheet ${review} input')?.value === ${JSON.stringify(monitoringDate)}`);
  await wait("document.activeElement?.matches('.aluno-details-sheet .accessible-modal-close')");
  const removeAction = `document.querySelector('${review} button[type=button]')`;
  await evaluate(removeAction + '.focus()');
  await wait(`document.activeElement === ${removeAction}`);
  const space = { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32 };
  await client.send('Input.dispatchKeyEvent', { ...space, type: 'keyDown', text: ' ', unmodifiedText: ' ' });
  await client.send('Input.dispatchKeyEvent', { ...space, type: 'keyUp' });
  await wait("document.activeElement?.dataset.testid === 'monitoring-remove-confirmation-cancel'");
  await evaluate("document.querySelector('[data-testid=monitoring-remove-confirmation-cancel]').click()");
  await wait(`document.activeElement === ${removeAction}`);
  assert.equal(await evaluate(`document.querySelector('${review} input').value`), monitoringDate);
  await evaluate(removeAction + '.click()');
  await wait("Boolean(document.querySelector('[data-testid=monitoring-remove-confirmation-confirm]'))");
  await evaluate("document.querySelector('[data-testid=monitoring-remove-confirmation-confirm]').click()");
  await wait(`document.querySelector('${review} [role=status]')?.textContent === 'Data removida.'
    && document.activeElement === document.querySelector('${review} input')`);
  await client.send('Page.navigate', { url: origin + '/dashboard' });
  await wait("Boolean(document.querySelector('.smart-notifications-trigger'))");
  await evaluate(openInbox);
  await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
  await selectMonitoringStudent();
  await wait(`document.querySelector('${review} [role=status]')?.textContent === 'Sem data programada.'`);
  writeFileSync(join(directory, 'inventory.json'), JSON.stringify({ candidateBuild, captures }, null, 2) + '\n');
  console.log('PASS: approved inbox, compact monitoring in both views, contextual link, keyboard, cancelled removal, confirmation and shared state');
}

try {
  const pupilId = randomUUID();
  docker(['exec', '-i', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'],
    "insert into public.perfis(user_id,nome,role,tipo_acesso,status) values ('" + user.id + "','Profissional QA','user','beta','ativo') on conflict (user_id) do update set tipo_acesso='beta',status='ativo';" +
    "insert into public.aceites_legais(user_id,politica_versao,termos_versao,politica_aceita,termos_aceitos,aceito_em) values ('" + user.id + "','1.0','1.0',true,true,now());" +
    "insert into public.alunos(id,user_id,nome,whatsapp,inicio,plano) values ('" + pupilId + "','" + user.id + "','Pessoa sintética QA','','2026-12-09','QA');" +
    `insert into public.smart_notifications(professional_id,event_key,category,event_type,title,body,target_path,read_at,created_at)
    select '${user.id}', 'visual:'||i, category,
      case i when 25 then 'installment_due' when 23 then 'installment_overdue' when 21 then 'contract_renewed' else event_type end,
      case i when 25 then 'Parcela próxima do vencimento' when 23 then 'Parcela vencida' when 21 then 'Contrato renovado' else title end,
      case i when 1 then 'Na próxima semana, revise o plano com o aluno e confirme se os horários escolhidos continuam disponíveis. Confira o retorno sobre a última sessão e prepare as opções discutidas durante o atendimento. Depois de confirmar o novo plano, registre o que foi combinado, incluindo como o aluno prefere acompanhar seu progresso e quando vocês podem conversar novamente.'
        when 25 then 'Confira a próxima parcela e o histórico de pagamentos.'
        when 23 then 'Confira a parcela em aberto e o histórico de pagamentos.'
        when 21 then 'O novo ciclo está disponível em Financeiro.' else body end,
      case category when 'financeiro' then '/financeiro?alunoId=${pupilId}' when 'alunos' then '/alunos?alunoId=${pupilId}' end,
      case when i in (21,22) then now() end, now() - (25-i) * interval '90 minutes'
    from generate_series(1,25) i
    join (values
      (0,'agenda','confirmation_pending','Confirmação pendente','Confira o horário do próximo atendimento.'),
      (1,'financeiro','contract_due','Contrato próximo do vencimento','Revise o contrato e combine os próximos passos.'),
      (2,'alunos','checkin_due','Check-in programado','Confira o acompanhamento que você agendou.'),
      (3,'financeiro','contract_expired','Contrato vencido','Confira as opções para continuar o acompanhamento.')
    ) examples(n,category,event_type,title,body) on i % 4 = n;`);
  await new Promise((resolve, reject) => server.once('error', reject).listen(47430, '127.0.0.1', resolve));
  chrome = await startChromeQa({ cdpPort, profileDir, headless: !headed });
  const mainTargetUrl = await getCdpWebSocketUrl(cdpPort);
  client = createCdpClient(mainTargetUrl);
  await client.ready;
  await client.send('Page.bringToFront');
  if (checkUpgrade) {
    await client.send('Page.enable');
    await client.send('Log.enable');
    await client.send('Network.enable');
    await client.send('ServiceWorker.enable');
    await client.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      if (location.origin === 'null') return;
      function log(value) {
        const history = JSON.parse(sessionStorage.getItem('aruka-qa-update-events') || '[]');
        sessionStorage.setItem('aruka-qa-update-events', JSON.stringify([...history, value]));
      }
      log({ event: 'document', path: location.pathname });
      const confirm = window.confirm;
      window.confirm = function (...args) {
        const result = confirm.apply(this, args);
        log({ event: 'confirm', result });
        return result;
      };
      const postMessage = ServiceWorker.prototype.postMessage;
      ServiceWorker.prototype.postMessage = function (data, ...args) {
        if (data?.type === 'SKIP_WAITING') {
          log({ event: 'SKIP_WAITING', state: this.state });
          if (${testRecovery}) return;
        }
        return postMessage.call(this, data, ...args);
      };
      navigator.serviceWorker.addEventListener('controllerchange', () => log({ event: 'controllerchange' }));
    })()` });
  }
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
    const snapshot = async label => ({
      label,
      browser: await evaluate(`(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        const slots = Object.fromEntries(['active','waiting','installing'].map(key => [key, registration?.[key]?.state ?? null]));
        const navigation = performance.getEntriesByType('navigation').at(-1);
        const workerCaches = [];
        for (const name of await caches.keys()) {
          if (!name.startsWith('workbox-precache')) continue;
          const cache = await caches.open(name);
          const indexes = await Promise.all((await cache.keys()).filter(key => new URL(key.url).pathname === '/index.html').map(async key => {
            const response = await cache.match(key);
            return { revision: new URL(key.url).searchParams.get('__WB_REVISION__'), entry: (await response.text()).match(/src="([^"]+\.js)"/)?.[1] };
          }));
          workerCaches.push({ name, indexes });
        }
        const debugCache = await caches.has('aruka-qa-worker-trace') && await caches.open('aruka-qa-worker-trace');
        const workerDiagnostics = debugCache && {
          message: await (await debugCache.match('/__qa_message__'))?.text(),
          skipWaiting: await (await debugCache.match('/__qa_skip_waiting__'))?.text(),
        };
        return { slots, controlling: navigator.serviceWorker.controller?.state,
          entry: document.querySelector('script[type=module][src]')?.getAttribute('src'),
          mounted: Boolean(document.querySelector('.app-sidebar')), workerDiagnostics,
          navigationWorker: Boolean(navigation?.workerStart), workerCaches,
          updateEvents: JSON.parse(sessionStorage.getItem('aruka-qa-update-events') || '[]') };
      })()`).catch(error => ({ error: error.message })),
    });
    await wait("location.pathname === '/dashboard'");
    await wait("navigator.serviceWorker.getRegistration().then(registration => Boolean(registration?.active))");
    if (!(await evaluate('Boolean(navigator.serviceWorker.controller)'))) await client.send('Page.reload');
    await wait("location.pathname === '/dashboard' && Boolean(navigator.serviceWorker.controller)");
    await wait("document.body.dataset.theme === 'dark' && Boolean(document.querySelector('.app-sidebar'))");
    const priorScript = await evaluate("document.querySelector('script[type=module][src]')?.getAttribute('src')");
    let secondTargetUrl;
    if (!singleClient) {
      secondTargetUrl = await getCdpWebSocketUrl(cdpPort);
      secondTab = createCdpClient(secondTargetUrl);
      await secondTab.ready;
      await secondTab.send('Page.navigate', { url: origin + '/dashboard' });
      for (let attempt = 0; attempt < 60; attempt++) {
        if (await evaluateCdp(secondTab, "Boolean(navigator.serviceWorker.controller && document.querySelector('.app-sidebar'))").catch(() => false)) break;
        await new Promise(resolve => setTimeout(resolve, 200));
      }
      assert.equal(await evaluateCdp(secondTab, "document.querySelector('script[type=module][src]')?.getAttribute('src')"), priorScript);
      await evaluateCdp(secondTab, "navigator.serviceWorker.addEventListener('controllerchange', () => sessionStorage.setItem('aruka-qa-controlled', 'yes'), { once: true })");
      await client.send('Page.bringToFront');
    }
    const traces = [await snapshot('baseline')];
    servedDist = dist;
    await client.send('Page.enable');
    await client.send('ServiceWorker.enable');
    if (nativeUpdate) await evaluate('navigator.serviceWorker.getRegistration().then(registration => registration.update()).then(() => true)');
    else await client.send('ServiceWorker.updateRegistration', { scopeURL: origin + '/' });
    const button = "Array.from(document.querySelectorAll('.pwa-panel-primary')).find(button => /atualizar/i.test(button.textContent))";
    await wait('Boolean(' + button + ')');
    traces.push(await snapshot('before-confirm'));
    await evaluate("void window.setTimeout(() => " + button + ".click(), 0)");
    let confirm;
    for (let attempt = 0; attempt < 60 && !confirm; attempt++) {
      confirm = client.takeEvent('Page.javascriptDialogOpening')?.params;
      if (!confirm) await new Promise(resolve => setTimeout(resolve, 200));
    }
    assert.equal(confirm?.type, 'confirm');
    await client.send('Page.handleJavaScriptDialog', { accept: true });
    const applied = "location.pathname === '/dashboard' && document.body.dataset.theme === 'dark' && navigator.serviceWorker.controller && document.querySelector('script[type=module][src]')?.getAttribute('src') !== " + JSON.stringify(priorScript);
    const tabEvidence = {
      singleClient, mainReloaded: false, secondTabControllerChanged: singleClient ? null : false,
      foreground: await evaluate('document.visibilityState'),
      secondVisibility: secondTab ? await evaluateCdp(secondTab, 'document.visibilityState') : null,
      newTabOfflinePrecache: false, newTabOnlineDeepLink: false,
    };
    assert.equal(tabEvidence.foreground, 'visible');
    if (!singleClient) assert.equal(tabEvidence.secondVisibility, 'hidden');
    async function reopenAfterClosingTabs() {
      const freshTarget = createCdpClient(await getCdpWebSocketUrl(cdpPort));
      await freshTarget.ready;
      try {
        await freshTarget.send('Page.enable');
        await freshTarget.send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
          if (location.origin !== ${JSON.stringify(origin)}) return;
          sessionStorage.setItem('aruka-qa-reopened-documents', String(Number(sessionStorage.getItem('aruka-qa-reopened-documents')) + 1));
        })()` });
        if (secondTargetUrl) await closeChromeTab(secondTargetUrl);
        await closeChromeTab(mainTargetUrl);
        await new Promise(resolve => setTimeout(resolve, 1500));
        await freshTarget.send('Page.navigate', { url: origin + '/dashboard?notificacoes=1' });
        for (let attempt = 0; attempt < 60; attempt++) {
          const state = await evaluateCdp(freshTarget, `(async () => {
            const registration = await navigator.serviceWorker.getRegistration();
            const controller = navigator.serviceWorker.controller;
            return {
              entry: document.querySelector('script[type=module][src]')?.getAttribute('src'),
              currentController: Boolean(controller && controller === registration?.active && !registration.waiting),
              servedByWorker: performance.getEntriesByType('navigation')[0]?.workerStart > 0,
              mounted: document.querySelectorAll('.smart-notifications-list li').length === 20,
              theme: document.body?.dataset.theme,
              deepLink: location.pathname === '/dashboard' && new URLSearchParams(location.search).get('notificacoes') === '1',
            };
          })()`).catch(() => null);
          if (state?.entry === candidateBuild.entry && state.currentController && state.servedByWorker && state.mounted && state.theme === 'dark' && state.deepLink) {
            tabEvidence.recoveredDocument = state;
            break;
          }
          await new Promise(resolve => setTimeout(resolve, 200));
        }
        tabEvidence.recoveredAfterClosingOldTabs = Boolean(tabEvidence.recoveredDocument);
        if (tabEvidence.recoveredAfterClosingOldTabs) {
          await new Promise(resolve => setTimeout(resolve, 1750));
          tabEvidence.reopenedDocumentCount = await evaluateCdp(freshTarget, "Number(sessionStorage.getItem('aruka-qa-reopened-documents'))");
          tabEvidence.passwordSignins = passwordSignins;
          assert.equal(tabEvidence.reopenedDocumentCount, 1, 'reopening did not start a reload loop');
          assert.equal(passwordSignins, 1, 'the same Auth session survived reopening');
        }
      } finally {
        freshTarget.close();
      }
    }
    try {
      if (testRecovery) {
        await wait("navigator.serviceWorker.getRegistration().then(registration => registration?.waiting?.state === 'installed')");
        assert.equal(await evaluate("document.querySelector('script[type=module][src]')?.getAttribute('src')"), priorScript);
        if (!recoveryFromBaseline) {
          await wait("document.querySelector('#pwa-panel-title')?.textContent === 'Atualização aguardando ativação'");
          assert.match(await evaluate("document.querySelector('#pwa-panel-description')?.textContent"), /Salve suas alterações.*feche todas as abas/);
        }
        tabEvidence.assistedGuidanceShown = await evaluate("document.querySelector('#pwa-panel-title')?.textContent === 'Atualização aguardando ativação'");
        traces.push(await snapshot('before-assisted-reopen'));
        await reopenAfterClosingTabs();
        assert.equal(tabEvidence.recoveredAfterClosingOldTabs, true, 'assisted recovery preserved session, theme, and deep link');
        console.log(recoveryFromBaseline
          ? 'PASS: baseline closed and candidate reopened in the same profile'
          : 'PASS: assisted PWA message, manual close and reopen in the same profile');
      } else {
        await wait(applied);
        tabEvidence.mainReloaded = true;
        console.log('PASS: PWA update automatically reloaded the current build with session and theme');
        const newBundle = await evaluate("document.querySelector('script[type=module][src]')?.getAttribute('src')");
        if (secondTargetUrl) {
          for (let attempt = 0; attempt < 40; attempt++) {
            if (await evaluateCdp(secondTab, "sessionStorage.getItem('aruka-qa-controlled') === 'yes'").catch(() => false)) break;
            await new Promise(resolve => setTimeout(resolve, 150));
          }
          assert.equal(await evaluateCdp(secondTab, "sessionStorage.getItem('aruka-qa-controlled')"), 'yes');
          tabEvidence.secondTabControllerChanged = true;
          await closeChromeTab(secondTargetUrl);
          secondTab.close();
        }
        const reopenedTargetUrl = await getCdpWebSocketUrl(cdpPort);
        assert.notEqual(reopenedTargetUrl, secondTargetUrl);
        secondTab = createCdpClient(reopenedTargetUrl);
        await secondTab.ready;
        await secondTab.send('Network.enable');
        await secondTab.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
        await secondTab.send('Page.navigate', { url: origin + '/dashboard?notificacoes=1' });
        for (let attempt = 0; attempt < 40; attempt++) {
          if (await evaluateCdp(secondTab, `document.querySelector('script[type=module][src]')?.getAttribute('src') === ${JSON.stringify(newBundle)} && Boolean(performance.getEntriesByType('navigation')[0]?.workerStart)`).catch(() => false)) break;
          await new Promise(resolve => setTimeout(resolve, 150));
        }
        assert.equal(await evaluateCdp(secondTab, "document.querySelector('script[type=module][src]')?.getAttribute('src')"), newBundle);
        assert.ok(await evaluateCdp(secondTab, "performance.getEntriesByType('navigation')[0]?.workerStart > 0"));
        tabEvidence.newTabOfflinePrecache = true;
        await secondTab.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
        await secondTab.send('Page.navigate', { url: origin + '/dashboard?notificacoes=1' });
        for (let attempt = 0; attempt < 60; attempt++) {
          if (await evaluateCdp(secondTab, "Boolean(document.querySelector('.smart-notifications-panel')) && document.body.dataset.theme === 'dark'").catch(() => false)) break;
          await new Promise(resolve => setTimeout(resolve, 200));
        }
        assert.ok(await evaluateCdp(secondTab, "Boolean(document.querySelector('.smart-notifications-panel')) && document.body.dataset.theme === 'dark'"));
        tabEvidence.newTabOnlineDeepLink = true;
        assert.equal(passwordSignins, 1);
        const documents = events => events.filter(e => e.event === 'document').length;
        assert.equal(documents((await snapshot('reload-check')).browser.updateEvents), documents(traces[0].browser.updateEvents) + 1);
        console.log('PASS: a new tab in the same profile loaded the precache offline and opened the notification deep link online');
      }
    } catch (error) {
      if (traceWorker && !tabEvidence.secondTabControllerChanged) {
        traces.push(await snapshot('automatic-timeout'));
        await reopenAfterClosingTabs();
      }
      throw error;
    } finally {
      if (!traces.some(trace => ['automatic-timeout', 'before-assisted-reopen'].includes(trace.label))) traces.push(await snapshot('after-confirm'));
      const versions = [];
      for (let event; (event = client.takeEvent('ServiceWorker.workerVersionUpdated'));) {
        versions.push(...event.params.versions.map(({ versionId, status, runningStatus }) => ({ versionId, status, runningStatus })));
      }
      const browserErrors = [];
      for (let event; (event = client.takeEvent('Log.entryAdded'));) {
        if (event.params.entry.level === 'error' && event.params.entry.source === 'network') browserErrors.push({ text: event.params.entry.text, pathname: new URL(event.params.entry.url ?? origin, origin).pathname });
      }
      const directory = 'reports/smart-notifications';
      const suffix = traceLabel || (testRecovery ? 'assisted-latest' : traceWorker ? 'diagnostic-latest' : 'latest');
      const traceName = `pwa-upgrade-${suffix}.json`;
      writeFileSync(join(directory, traceName), JSON.stringify({ candidateBuild, nativeUpdate, testRecovery, recoveryFromBaseline, traces, tabEvidence, requests: upgradeRequests, versions, browserErrors }, null, 2) + '\n');
    }
  }
  if (backgroundIdle) {
    await wait("location.pathname === '/dashboard' && Boolean(document.querySelector('.smart-notifications-trigger'))");
    await client.send('Page.navigate', { url: origin + '/dashboard?notificacoes=1' });
    await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
    const sql = query => docker(['exec', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-Atc', query]);
    const counts = () => sql(`select (select count(*) from auth.sessions where user_id='${user.id}') || ':' || (select count(*) from private.smart_push_subscriptions where professional_id='${user.id}')`);
    const chunk = readFileSync(join(dist, 'index.html'), 'utf8');
    assert.ok(chunk.includes(candidateEntry));
    const assetNames = (await import('node:fs')).readdirSync(join(dist, 'assets'));
    const supabaseEntry = assetNames.find(name => /^supabase-.*\.js$/.test(name));
    assert.ok(supabaseEntry);
    await evaluate(`import('/assets/${supabaseEntry}').then(module => {window.qaAuth = Object.values(module).find(value => value?.auth && value?.rpc);return Boolean(window.qaAuth)})`).then(assert.ok);
    const endpoint = 'https://fcm.googleapis.com/wp/' + randomUUID();
    const push = { p_endpoint: endpoint, p_p256dh: 'B' + 'A'.repeat(86), p_auth: 'A'.repeat(22) };
    await client.send('Browser.grantPermissions', { origin, permissions: ['notifications'] });
    await wait("navigator.serviceWorker.getRegistration().then(registration => Boolean(registration?.active))");
    if (enrollmentDiagnostic && process.argv.includes('--provider-probe')) {
      // The fresh profile uses the browser's real PushManager for this single
      // provider probe. No subscription payload is logged or sent to our API.
      const probe = await evaluate(`(async () => {
        const registration = await navigator.serviceWorker.getRegistration();
        if (await registration.pushManager.getSubscription()) return { result: 'unexpected-existing-subscription' };
        const started = performance.now();
        const attempt = registration.pushManager.subscribe({
          userVisibleOnly: true, applicationServerKey: new Uint8Array(${JSON.stringify([...qaVapid])}),
        }).then(async subscription => {
          const removed = await subscription.unsubscribe();
          const remaining = await registration.pushManager.getSubscription();
          return { result: 'subscribed', removed, remaining: Boolean(remaining) };
        }).catch(error => ({
          result: 'rejected', name: ['AbortError', 'NotAllowedError', 'InvalidStateError', 'NotSupportedError', 'NetworkError'].includes(error?.name) ? error.name : 'unknown',
          category: /push service error/i.test(error?.message) ? 'push-service-error' : /network|connect/i.test(error?.message) ? 'network' : 'unclassified',
        }));
        const result = await Promise.race([attempt, new Promise(resolve => setTimeout(() => resolve({ result: 'timeout' }), 15000))]);
        return { ...result, durationMs: Math.round(performance.now() - started) };
      })()`);
      assert.notEqual(probe.result, 'unexpected-existing-subscription');
      if (probe.result === 'subscribed') assert.equal(probe.remaining, false);
      console.log('NATIVE PROVIDER PROBE ' + JSON.stringify(probe));
    }
    await evaluate(`(() => {
      const fixture = ${JSON.stringify(push)};
      window.qaNative = { active: null, subscribed: 0, unsubscribed: 0 };
      const subscription = {
        options: { applicationServerKey: new Uint8Array(${JSON.stringify([...qaVapid])}).buffer },
        toJSON: () => ({ endpoint: fixture.p_endpoint, keys: { p256dh: fixture.p_p256dh, auth: fixture.p_auth } }),
        unsubscribe: async () => { qaNative.active = null; qaNative.unsubscribed++; return true; },
      };
      PushManager.prototype.getSubscription = async () => qaNative.active;
      PushManager.prototype.subscribe = async () => {
        qaNative.subscribed++;
        if (qaNative.fail) throw new DOMException('Registration failed - push service error QA-SECRET', 'AbortError');
        qaNative.active = subscription; return subscription;
      };
    })()`);
    async function activate() {
      await evaluate("if (!document.querySelector('.smart-notification-devices')) document.querySelector('button[aria-label=Preferências]').click()");
      await wait("Boolean(document.querySelector('.smart-notification-devices .btn-secondary:not([disabled])'))");
      await evaluate("document.querySelector('.smart-notification-devices .btn-secondary').click()");
      await wait("document.querySelector('.smart-notification-devices')?.textContent.includes('Inscrição desta sessão')");
    }
    if (enrollmentDiagnostic) {
      await evaluate("document.querySelector('button[aria-label=Preferências]').click()");
      await wait("Boolean(document.querySelector('.smart-notification-devices .btn-secondary:not([disabled])'))");
      await evaluate(`(() => {
        window.qaNative.fail = true;
        window.qaClipboard = '';
        Object.defineProperty(navigator.clipboard, 'writeText', { configurable: true, value: async text => { window.qaClipboard = text; } });
        const button = document.querySelector('.smart-notification-devices .btn-secondary');
        button.click(); button.click();
      })()`);
      await wait("Boolean(document.querySelector('.smart-push-diagnostic textarea'))");
      const failed = await evaluate("JSON.parse(document.querySelector('.smart-push-diagnostic textarea').value)");
      assert.equal(failed.failure.operation, 'subscribe');
      assert.equal(failed.failure.name, 'AbortError');
      assert.equal(failed.failure.category, 'push-service-error');
      assert.equal(failed.rpcDispatchAttempted, false);
      const diagnosticAsset = assetNames.find(name => name.endsWith('.js') &&
        readFileSync(join(dist, 'assets', name), 'utf8').includes('aruka-push-enrollment-v1'));
      assert.ok(diagnosticAsset);
      assert.equal(failed.bundle, diagnosticAsset);
      assert.equal(await evaluate('qaNative.subscribed'), 1);
      assert.equal(counts(), '2:0');
      assert.ok(!JSON.stringify(failed).includes('QA-SECRET'));
      assert.equal(failed.steps.at(-1).operation, 'ui.update');
      await evaluate("document.querySelector('.smart-push-diagnostic button').click()");
      await wait("document.querySelector('.smart-push-diagnostic')?.textContent.includes('Diagnóstico copiado')");
      assert.deepEqual(await evaluate('JSON.parse(qaClipboard)'), failed);
      // Exercise expiry through the real component timer without waiting 15 minutes.
      await evaluate(`(() => {
        window.qaSetTimeout = window.setTimeout;
        window.setTimeout = (handler, delay, ...args) => qaSetTimeout(handler, delay > 870000 && delay <= 900000 ? 10 : delay, ...args);
        qaNative.fail = false;
        document.querySelector('.smart-notification-devices > .btn-secondary').click();
      })()`);
      await wait("document.querySelector('.smart-notification-devices')?.textContent.includes('Inscrição desta sessão')");
      await wait("!document.querySelector('.smart-push-diagnostic')");
      await evaluate("window.setTimeout = window.qaSetTimeout");
      assert.equal(counts(), '2:1');
      console.log('PASS: failure stage, single activation, sanitized copy, build identification, real RPC success, bounded report expiry');
    }
    await activate();
    assert.equal(await evaluate('qaNative.subscribed'), enrollmentDiagnostic ? 2 : 1);
    if (receiptDiagnostic) {
      await client.send('ServiceWorker.enable');
      let registration;
      for (let attempt = 0; attempt < 60 && !registration; attempt++) {
        const event = client.takeEvent('ServiceWorker.workerRegistrationUpdated');
        registration = event?.params.registrations.find(item => item.scopeURL === origin + '/');
        if (!registration) await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.ok(registration?.registrationId);
      const scope = await evaluate("caches.open('aruka-push-device-v1').then(c=>c.match('/__aruka_push_binding__')).then(r=>r.json()).then(b=>b.id)");
      const receiptId = randomUUID();
      await client.send('ServiceWorker.deliverPushMessage', { origin, registrationId: registration.registrationId,
        data: JSON.stringify({ delivery: receiptId, subscription: scope, body: 'PRIVATE-RECEIPT-QA' }) });
      await wait(`navigator.serviceWorker.getRegistration().then(r=>r.getNotifications()).then(n=>n.some(i=>i.tag===${JSON.stringify('aruka:' + receiptId)}))`);
      const readReceipt = async () => {
        await wait("Boolean(document.querySelector('.smart-push-receipt-diagnostic > button:not([disabled])'))");
        await evaluate("document.querySelector('.smart-push-receipt-diagnostic > button').click()");
        await wait("Boolean(document.querySelector('textarea[aria-label=\"Diagnóstico de recebimento\"]'))");
        return evaluate("JSON.parse(document.querySelector('textarea[aria-label=\"Diagnóstico de recebimento\"]').value)");
      };
      let report;
      for (let attempt = 0; attempt < 8; attempt++) {
        report = await readReceipt();
        if (report.records.some(r => r.correlationId === receiptId && r.steps.some(s => s.stage === 'notification.show.success'))) break;
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      assert.equal(report.storageStatus, 'available');
      assert.ok(report.records.some(r => r.correlationId === receiptId && r.steps.some(s => s.stage === 'notification.show.success')));
      assert.equal(JSON.stringify(report).includes(scope), false);
      assert.equal(JSON.stringify(report).includes('PRIVATE-RECEIPT-QA'), false);
      assert.ok(await evaluate("Boolean(document.querySelector('textarea[aria-label=\"Diagnóstico da inscrição\"]'))"));
      await evaluate(`Object.defineProperty(navigator.clipboard,'writeText',{configurable:true,value:async text=>{window.qaReceiptClipboard=text;}})`);
      await evaluate("document.querySelector('.smart-push-receipt-diagnostic button:nth-of-type(2)').click()");
      await wait("Boolean(window.qaReceiptClipboard)");
      assert.deepEqual(await evaluate('JSON.parse(window.qaReceiptClipboard)'), report);
      const beforeReloadCounts = counts();
      await client.send('Page.navigate', { url: origin + '/dashboard?notificacoes=1' });
      await wait("document.querySelectorAll('.smart-notifications-list li').length===20");
      await evaluate("document.querySelector('button[aria-label=Preferências]').click()");
      const recovered = await readReceipt();
      assert.ok(recovered.records.some(r => r.correlationId === receiptId));
      assert.equal(counts(), beforeReloadCounts);
      assert.equal(passwordSignins, 1);
      await evaluate(`import('/assets/${supabaseEntry}').then(m=>{window.qaAuth=Object.values(m).find(v=>v?.auth&&v?.rpc);return true})`);
      await evaluate("qaAuth.auth.signOut().then(r=>!r.error)");
      await wait("location.pathname==='/login' && Boolean(document.querySelector('input[type=password]'))");
      assert.equal(await evaluate("Boolean(document.querySelector('.smart-push-receipt-diagnostic'))"), false);
      await evaluate("(() => { const values = " + JSON.stringify(credentials) + "; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for (const type of ['email','password']) { const input=document.querySelector('input[type='+type+']'); set.call(input,values[type]); input.dispatchEvent(new Event('input',{bubbles:true})); } document.querySelector('form').requestSubmit(); })()");
      await wait("location.pathname==='/dashboard'");
      await client.send('Page.navigate', { url: origin + '/dashboard?notificacoes=1' });
      await wait("document.querySelectorAll('.smart-notifications-list li').length===20");
      await evaluate("document.querySelector('button[aria-label=Preferências]').click()");
      await wait("document.querySelector('.smart-notification-devices')?.textContent.includes('Nenhum dispositivo inscrito')");
      assert.equal(await evaluate("Boolean(document.querySelector('.smart-push-receipt-diagnostic'))"), false);
      assert.equal(passwordSignins, 2);
      console.log('PASS: authenticated preferences, separate enrollment/receipt reports, copied sanitized receipt, reopen with preserved registration, same-account new session cannot retrieve revoked subscription report');
    } else {
    if (enrollmentDiagnostic) {
      await wait("Boolean(document.querySelector('.smart-push-diagnostic textarea'))");
      const successful = await evaluate("JSON.parse(document.querySelector('.smart-push-diagnostic textarea').value)");
      assert.equal(successful.result, 'activated');
      assert.equal(successful.rpcDispatchAttempted, true);
      assert.notEqual(successful.correlationId.length, 0);
    }
    const another = await fetch('http://127.0.0.1:46426/rpc/smart_push_register', {
      method: 'POST', headers: { Authorization: 'Bearer ' + signupSession.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...push, p_endpoint: 'https://fcm.googleapis.com/wp/' + randomUUID() }),
    });
    assert.equal(another.status, 200);
    assert.equal(counts(), '2:2');
    const otherTarget = await getCdpWebSocketUrl(cdpPort);
    secondTab = createCdpClient(otherTarget);
    await secondTab.ready;
    await secondTab.send('Page.bringToFront');
    await wait("document.visibilityState === 'hidden'");
    await evaluate("localStorage.setItem('aruka_last_activity',String(Date.now()-8*3600000))");
    assert.equal(await evaluate("qaAuth.auth.refreshSession().then(result => !result.error && Boolean(result.data.session))"), true);
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.equal(counts(), '2:2');
    assert.equal(logoutCalls, 0);
    const beforeResume = protectedRequests;
    await client.send('Page.bringToFront');
    await wait("location.pathname === '/login' && Boolean(document.querySelector('input[type=password]'))");
    if (enrollmentDiagnostic) assert.equal(await evaluate("Boolean(document.querySelector('.smart-push-diagnostic'))"), false);
    assert.equal(protectedRequests, beforeResume, 'no protected request after returning expired');
    assert.equal(counts(), '0:0');
    assert.equal(logoutCalls, 1);
    assert.equal(await evaluate('qaNative.unsubscribed'), 0);
    assert.equal(await evaluate("caches.open('aruka-push-device-v1').then(cache => cache.match('/__aruka_push_binding__')).then(Boolean)"), true);
    await evaluate("(() => { const values = " + JSON.stringify(credentials) + "; const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for (const type of ['email','password']) { const input=document.querySelector('input[type='+type+']'); set.call(input,values[type]); input.dispatchEvent(new Event('input',{bubbles:true})); } document.querySelector('form').requestSubmit(); })()");
    await wait("location.pathname === '/dashboard' && location.search === '?notificacoes=1' && document.querySelectorAll('.smart-notifications-list li').length === 20");
    assert.equal(passwordSignins, 2);
    assert.equal(counts(), '1:0');
    await activate();
    assert.equal(await evaluate('qaNative.subscribed'), enrollmentDiagnostic ? 2 : 1);
    assert.equal(await evaluate('qaNative.unsubscribed'), 0);
    assert.equal(await evaluate(`qaAuth.rpc('smart_push_register',${JSON.stringify(push)}).then(result => !result.error)`), true);
    assert.equal(counts(), '1:1');
    await evaluate("document.querySelector('.smart-notification-devices li button').click()");
    await wait("document.querySelector('.smart-notification-devices')?.textContent.includes('Nenhum dispositivo inscrito')");
    assert.equal(counts(), '1:1', 'revoked row retained for history');
    assert.equal(await evaluate('qaNative.unsubscribed'), 1);
    sql(`delete from auth.sessions where user_id='${user.id}'`);
    assert.equal(await evaluate("qaAuth.auth.refreshSession().then(result => Boolean(result.error))"), true);
    await wait("location.pathname === '/login' && Boolean(document.querySelector('input[type=password]'))");
    assert.equal(counts(), '0:0');
    const generated = await fetch(authOrigin + '/admin/generate_link', {
      method: 'POST', headers: { Authorization: 'Bearer ' + localToken('service_role'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ type: 'recovery', email: credentials.email, redirect_to: origin + '/redefinir-senha' }),
    });
    assert.equal(generated.status, 200);
    const link = new URL((await generated.json()).action_link);
    assert.equal(link.origin, authOrigin);
    assert.equal(link.pathname, '/verify');
    const verified = await fetch(link, { redirect: 'manual' });
    assert.ok([302, 303].includes(verified.status));
    const fragment = new URL(verified.headers.get('location')).hash;
    assert.ok(new URLSearchParams(fragment.slice(1)).has('access_token'));
    await evaluate("localStorage.setItem('aruka_last_activity',String(Date.now()-31*60000))");
    await client.send('Page.navigate', { url: origin + '/redefinir-senha' + fragment });
    await wait("location.pathname === '/redefinir-senha' && document.querySelectorAll('input[type=password]').length === 2 && !location.hash");
    assert.ok(await evaluate("Date.now()-Number(localStorage.getItem('aruka_last_activity'))<60000"));
    console.log('PASS: real isolated password auth, two sessions and registrations, hidden refresh at eight-hour marker, global logout at visible return, zero protected requests before login, contextual Central restored, same simulated native subscription reused through real UI/RPC without duplicates, individual revocation, administrative revocation, verified recovery link with stale activity marker');
    }
  } else if (quietHours) {
    await verifyQuietHours({ client, evaluate, wait, pupilId, userId: user.id });
  } else if (scopeVisual) {
    await verifyScopeVisual({ client, evaluate, wait, pupilId, userId: user.id });
  } else if (g9Visual) {
    await verifyG9Visual({ client, evaluate, wait, pupilId });
  } else if (!testRecovery && !upgradeOnly) {
    await wait("document.querySelector('.smart-notifications-badge')?.textContent === '23'");
    await wait("navigator.serviceWorker.getRegistration().then(registration => Boolean(registration?.active))");
    const open = "(() => { const trigger = document.querySelector('.smart-notifications-trigger'); trigger.focus(); trigger.click(); })()";
    await evaluate(open);
    await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
    await wait("document.activeElement?.classList.contains('accessible-modal-close')");
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', modifiers: 8, windowsVirtualKeyCode: 9 });
    await wait("document.activeElement?.textContent === 'Carregar mais'");
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await wait("document.activeElement?.classList.contains('accessible-modal-close')");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Carregar mais').click()");
    await wait("document.querySelectorAll('.smart-notifications-list li').length === 25");
    const scrollInboxToTop = "document.querySelector('.smart-notifications-panel .accessible-modal-body').scrollTop = 0";

    const evidence = 'reports/smart-notifications/screenshots/refinement';
    const matrix = [];
    async function capture(name) {
      if (checkUpgrade || verifyInterfaces) return;
      mkdirSync(evidence, { recursive: true });
      const shot = await client.send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(evidence, name + '.png'), Buffer.from(shot.data, 'base64'));
    }
    async function captureUpdatedInterface(name, expression) {
      const directory = 'reports/smart-notifications/screenshots/qualification';
      mkdirSync(directory, { recursive: true });
      for (const width of [320, 390, 1366]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 768 });
        for (const theme of ['light', 'dark']) {
          await evaluate("document.body.dataset.theme = " + JSON.stringify(theme));
          await wait(expression);
          const shot = await client.send('Page.captureScreenshot', { format: 'png' });
          writeFileSync(join(directory, name + '-' + theme + '-' + width + '.png'), Buffer.from(shot.data, 'base64'));
        }
      }
    }
    for (const theme of ['light', 'dark']) {
      await evaluate("document.body.dataset.theme = " + JSON.stringify(theme));
      for (const width of [320, 360, 390, 768, 1024, 1280, 1366, 1440, 1920]) {
        await client.send('Emulation.setDeviceMetricsOverride', { width, height: 820, deviceScaleFactor: 1, mobile: width < 768 });
        await evaluate(scrollInboxToTop);
        const measure = await evaluate(`(() => {
          const p=document.querySelector('.smart-notifications-panel'), b=p.querySelector('.accessible-modal-body');
          const r=p.getBoundingClientRect(), area=b.getBoundingClientRect();
          const toolbar=p.querySelector('.smart-notifications-tools').getBoundingClientRect();
          const completeCards=[...b.querySelectorAll('li')].filter(item => {
            const card=item.getBoundingClientRect(); return card.top>=toolbar.bottom && card.bottom<=area.bottom;
          }).length;
          return {viewport:innerWidth,left:r.left,right:r.right,overflow:b.scrollWidth-b.clientWidth,
            backgroundLocked:getComputedStyle(document.documentElement).overflow==='hidden', completeCards};
        })()`);
        assert.ok(measure.left >= 0 && measure.right <= measure.viewport + 1 && measure.overflow <= 1, JSON.stringify({ theme, width, ...measure }));
        assert.equal(measure.backgroundLocked, true);
        matrix.push({ theme, width, ...measure });
        if ([320, 390, 1366].includes(width)) await capture(theme + '-' + width);
      }
    }
    if (!checkUpgrade && !verifyInterfaces) writeFileSync(join(evidence, 'matrix.json'), JSON.stringify(matrix, null, 2) + '\n');
    await client.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 820, deviceScaleFactor: 1, mobile: true });
    await evaluate("document.querySelector('.smart-notifications-list li:last-child').scrollIntoView({block:'center'})");
    assert.ok(await evaluate("document.querySelector('.smart-notifications-list li:last-child p').textContent.endsWith('conversar novamente.')"));
    await capture('long-description');
    await evaluate(scrollInboxToTop);
    await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Preferências').click()");
    await wait("Boolean(document.querySelector('.smart-notifications-preferences'))");
    if (verifyInterfaces) {
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('[data-agenda-lead]')].map(row =>
        [row.querySelector('input').value, row.querySelector('select').value])`), [['48', 'hours'], ['24', 'hours'], ['2', 'hours']]);
      await captureUpdatedInterface('agenda-leads', `(() => {
        const row = document.querySelector('[data-agenda-lead]');
        row?.closest('fieldset')?.scrollIntoView({block:'start'});
        return row?.scrollWidth === row?.clientWidth;
      })()`);
      await evaluate(`(() => {
        const row = document.querySelector('[data-agenda-lead=upcoming_lead_minutes]');
        const input = row.querySelector('input');
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '1.55');
        input.dispatchEvent(new Event('input', {bubbles: true}));
      })()`);
    }
    await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 820, deviceScaleFactor: 1, mobile: true });
    for (const theme of ['light', 'dark']) {
      await evaluate("document.body.dataset.theme = " + JSON.stringify(theme));
      await capture('preferences-' + theme);
    }
    await wait("document.querySelector('.smart-notification-devices')?.textContent.includes('Nenhum dispositivo inscrito.')");
    await evaluate("document.querySelector('.smart-notification-devices').scrollIntoView({block:'center'})");
    await capture('preferences-channels-dark');
    await evaluate("document.querySelector('.smart-notifications-preferences').requestSubmit()");
    await wait("document.querySelector('.smart-notifications-preferences')?.textContent.includes('Preferências salvas.')");
    if (verifyInterfaces) {
      const persisted = docker(['exec', db, 'psql', '-U', 'postgres', '-d', 'postgres', '-Atc',
        "select upcoming_lead_minutes from public.smart_notification_preferences where professional_id='" + user.id + "';"]);
      assert.equal(persisted, '93');
    }
    await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Salvar preferências').click()");
    await wait("document.querySelector('.smart-notifications-preferences')?.textContent.includes('Preferências salvas.')");
    await wait("document.querySelector('.smart-notification-checkins select')?.options.length === 2");
    await evaluate("(() => { const select = document.querySelector('.smart-notification-checkins select'); select.selectedIndex = 1; select.dispatchEvent(new Event('change',{bubbles:true})); })()");
    await wait("Boolean(document.querySelector('.smart-notification-checkins input[type=date]'))");
    await evaluate("document.querySelector('.smart-notification-checkins .smart-notifications-preferences').requestSubmit()");
    await wait("document.querySelector('.smart-notification-checkins')?.textContent.includes('Agenda de check-in salva.')");
    if (verifyInterfaces) {
      assert.equal(await evaluate("Boolean(document.querySelector('[data-monitoring-kind]'))"), false);
    }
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
    await capture('error');
    failNotifications = false;
    await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Tentar novamente').click()");
    await wait("document.querySelectorAll('.smart-notifications-list li').length === 20");
    await evaluate("(() => { const select = document.querySelector('select[aria-label=Categoria]'); select.value = 'financeiro'; select.dispatchEvent(new Event('change', {bubbles:true})); })()");
    await wait("document.querySelectorAll('.smart-notifications-list li').length > 0 && [...document.querySelectorAll('.smart-notifications-category')].every(el => el.textContent === 'Financeiro')");
    const clickCardAction = (title, label) => evaluate(`(() => {
      const row = Array.from(document.querySelectorAll('.smart-notifications-list li')).find(el => el.querySelector('h3').textContent === ${JSON.stringify(title)});
      Array.from(row.querySelectorAll('button')).find(button => button.getAttribute('aria-label') === ${JSON.stringify(label)}).click();
    })()`);
    await clickCardAction('Parcela próxima do vencimento', 'Marcar como lida');
    await wait("document.querySelector('.smart-notifications-badge')?.textContent === '22'");
    await wait("document.querySelector('.smart-notifications-list li:first-child h3')?.textContent === 'Parcela próxima do vencimento' && !document.querySelector('.smart-notifications-list li:first-child .smart-notifications-unread')");
    await clickCardAction('Parcela vencida', 'Adiar por 1 hora');
    await wait("document.querySelector('.smart-notifications-badge')?.textContent === '21'");
    await wait("document.querySelector('.smart-notifications-list li') && ![...document.querySelectorAll('.smart-notifications-list h3')].some(el => el.textContent === 'Parcela vencida')");
    await evaluate("document.querySelector('.smart-notifications-filters button').click()");
    await wait("document.querySelector('.smart-notifications-list li:nth-child(2) h3')?.textContent === 'Confirmação pendente'");
    await clickCardAction('Confirmação pendente', 'Dispensar');
    await wait("document.querySelector('.smart-notifications-badge')?.textContent === '20'");
    await wait("document.querySelector('.smart-notifications-list li:nth-child(2) h3')?.textContent === 'Check-in programado'");
    await evaluate("Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'Marcar todas como lidas').click()");
    await wait("!document.querySelector('.smart-notifications-badge')");
    await evaluate("document.querySelector('.smart-notifications-filters button:nth-of-type(2)').click()");
    await wait("document.querySelector('.smart-notifications-panel')?.textContent.includes('Nenhuma notificação neste filtro')");
    await capture('empty-unread');
    await evaluate("document.querySelector('.smart-notifications-filters button').click()");
    await wait("document.querySelector('.smart-notifications-list li:first-child .smart-notifications-context')?.textContent.includes('Ver contrato')");
    await evaluate("document.querySelector('.smart-notifications-list li:first-child .smart-notifications-context').click()");
    await wait("location.pathname === '/financeiro' && new URLSearchParams(location.search).get('alunoId') === " + JSON.stringify(pupilId) + " && !document.querySelector('.smart-notifications-panel')");
    assert.equal(await evaluate("getComputedStyle(document.documentElement).overflow === 'hidden'"), false);

    if (verifyInterfaces) {
      await client.send('Page.navigate', { url: origin + '/alunos?alunoId=' + pupilId });
      await wait("Boolean(document.querySelector('.aluno-details [data-testid=aluno-details-observacoes]'))");
      assert.equal(await evaluate("Boolean(document.querySelector('[data-testid=student-monitoring-schedule]'))"), false);
      console.log('PASS: check-in preferences, student details and exact Agenda reminder minutes');
    }

    await wait("navigator.serviceWorker.getRegistrations().then(items => items.length === 1)");
    await wait("Notification.permission === 'default'");
    // Inject a Push event in the synthetic profile. This does not contact a push provider.
    await client.send('ServiceWorker.enable');
    await client.send('Browser.setPermission', { origin, permission: { name: 'notifications' }, setting: 'granted' });
    await wait("Notification.permission === 'granted'");
    if (process.argv.includes('--provider-probe')) {
      assert.ok(await evaluate("window.isSecureContext && Boolean(window.PushManager)"));
      const keys = createECDH('prime256v1');
      const publicBytes = Array.from(keys.generateKeys());
      const probe = await evaluate("navigator.serviceWorker.getRegistration().then(r => Promise.race([" +
        "r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: new Uint8Array(" + JSON.stringify(publicBytes) + ") })" +
        ".then(sub => sub.unsubscribe().then(ok => ok ? 'SUBSCRIBED_AND_UNSUBSCRIBED' : 'SUBSCRIBED'))" +
        ".catch(error => 'UNAVAILABLE_' + error.name)," +
        "new Promise(resolve => setTimeout(() => resolve('TIMEOUT'), 10000))]))");
      console.log('Browser push provider probe (' + (headed ? 'headed' : 'headless') + '): ' + probe);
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

    console.log('PASS: inbox, total count, pagination, filters, card actions, preferences, retry, contextual link, focus trap and 18 layout measurements');
  }
} finally {
  secondTab?.close();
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
