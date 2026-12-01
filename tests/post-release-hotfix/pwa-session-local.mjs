import { createServer } from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve, relative, extname, join } from 'node:path';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createCdpClient, evaluateCdp, getCdpWebSocketUrl, sleep, startChromeQa } from '../../scripts/lib/browser-qa-runtime.mjs';
import { loadQaEnvFile } from '../../scripts/lib/qa-environment-guard.mjs';
import { stopOwnedProcessTree } from '../../scripts/lib/qa-process-cleanup.mjs';

loadQaEnvFile();
assert.match(process.env.VITE_SUPABASE_URL ?? '', /^http:\/\/(?:localhost|127\.0\.0\.1):54321\/?$/);
assert.equal(process.env.QA_USER_EMAIL, 'qa.local@aruka.test');
assert.ok(process.env.QA_USER_PASSWORD);
const oldBuild = resolve('.dashboard-qa/hotfix-legacy-bundle/dist');
const currentBuild = resolve('.dashboard-qa/hotfix-rc-exact/dist');
assert.notDeepEqual(await readFile(join(oldBuild, 'sw.js')), await readFile(join(currentBuild, 'sw.js')));

const port = 18520;
const cdpPort = 19520;
const origin = `http://127.0.0.1:${port}`;
const profileDir = join(process.env.TEMP || process.env.TMP, `aruka-hotfix-pwa-${process.pid}`);
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
let activeBuild = oldBuild;
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, origin).pathname);
    const file = extname(path) ? resolve(activeBuild, `.${path}`) : join(activeBuild, 'index.html');
    const inBuild = relative(activeBuild, file);
    if (inBuild.startsWith('..') || !(await stat(file)).isFile()) throw Error('Not found');
    res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404).end();
  }
});

let chrome, client;
let passwordRequests = 0;
const wait = async (expression, label) => {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (await evaluateCdp(client, expression)) return;
    await sleep(200);
  }
  throw Error(`PWA_SESSION_TIMEOUT ${label}`);
};
const go = path => client.send('Page.navigate', { url: origin + path });
const ready = (path) => wait(`location.pathname===${JSON.stringify(path)} && !!document.querySelector('.app-sidebar')`, path);

function countPasswordRequests() {
  let event = client.takeEvent('Network.requestWillBeSent');
  while (event) {
    const request = event.params.request;
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/auth/v1/token' && url.searchParams.get('grant_type') === 'password') passwordRequests++;
    event = client.takeEvent('Network.requestWillBeSent');
  }
  return passwordRequests;
}

async function openBrowser() {
  chrome = await startChromeQa({ cdpPort, profileDir });
  client = createCdpClient(await getCdpWebSocketUrl(cdpPort));
  await client.ready;
  await client.send('Page.enable');
  await client.send('Runtime.enable');
  await client.send('Network.enable');
}

async function submit(password) {
  await wait(`!!document.querySelector('input[type=password]')`, 'password input');
  const count = countPasswordRequests();
  await evaluateCdp(client, `(() => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    for (const [selector,value] of [['input[type="email"]',${JSON.stringify(process.env.QA_USER_EMAIL)}],['input[type="password"]',${JSON.stringify(password)}]]) {
      const field = document.querySelector(selector);
      set.call(field,value);
      field.dispatchEvent(new Event('input',{bubbles:true}));
    }
    document.querySelector('button[type=submit]').click();
    return true;
  })()`);
  for (let attempt = 0; countPasswordRequests() === count && attempt < 50; attempt++) await sleep(100);
  assert.equal(countPasswordRequests(), count+1);
}

try {
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  await openBrowser();
  await go('/');
  await wait(`!!document.querySelector('.landing-login-link')`, 'landing login link');
  await evaluateCdp(client, `document.querySelector('.landing-login-link').click()`);
  await submit('qa-intentionally-invalid-password');
  await wait(`location.pathname==='/login' && /invalid login credentials/i.test(document.body.innerText)`, 'invalid credentials');
  await submit(process.env.QA_USER_PASSWORD);
  await ready('/dashboard');
  await wait(`navigator.serviceWorker.getRegistration().then(registration => !!registration?.active)`, 'old service worker active');
  await client.send('Emulation.setDeviceMetricsOverride', { width:1440,height:900,deviceScaleFactor:1,mobile:false });
  await go('/contato-alunos');
  await wait(`!!document.querySelector('.contact-settings-form')`, 'baseline contact layout');
  const overlap = await evaluateCdp(client, `document.querySelector('.contact-settings-heading').getBoundingClientRect().left < document.querySelector('.app-sidebar').getBoundingClientRect().right`);
  assert.ok(overlap, 'expected desktop overlap on baseline');
  const screenshotDir = 'reports/post-release-hotfix/screenshots';
  await mkdir(screenshotDir, { recursive: true });
  const image = await client.send('Page.captureScreenshot', { format:'png' });
  await writeFile(join(screenshotDir, 'contact-desktop-before.png'), Buffer.from(image.data, 'base64'));
  await go('/financeiro');
  await ready('/financeiro');
  await client.send('Page.reload');
  await ready('/financeiro');
  await wait(`!!navigator.serviceWorker.controller`, 'old build under service worker');

  await client.send('Page.navigate', { url: 'about:blank' });
  await wait(`location.href==='about:blank'`, 'app closed');
  await go('/financeiro');
  activeBuild = currentBuild;
  await ready('/financeiro');
  await evaluateCdp(client, `navigator.serviceWorker.getRegistration().then(registration => registration.update()).then(() => true)`);
  await wait(`!![...document.querySelectorAll('.pwa-panel-primary')].find(button => /atualizar/.test(button.innerText.toLowerCase()))`, 'update offered');
  const oldScript = await evaluateCdp(client, `document.querySelector('script[type="module"][src]').src`);
  await evaluateCdp(client, `[...document.querySelectorAll('.pwa-panel-primary')].find(button => /atualizar/.test(button.innerText.toLowerCase())).click()`);
  await wait(`document.querySelector('script[type="module"][src]')?.src!==${JSON.stringify(oldScript)} && !!document.querySelector('.app-sidebar')`, 'new assets and restored session');
  assert.equal(countPasswordRequests(), 2);
  console.log('PWA_SESSION_UPDATE_PASS active_session=preserved reload=ok reopen=ok invalid_credentials=blocked password_requests=2');

  await evaluateCdp(client, `document.querySelector('.app-sidebar-toggle').click()`);
  await wait(`!![...document.querySelectorAll('.app-sidebar-account-menu button')].find(button => button.innerText.trim()==='Sair')`, 'logout available');
  await evaluateCdp(client, `[...document.querySelectorAll('.app-sidebar-account-menu button')].find(button => button.innerText.trim()==='Sair').click()`);
  await wait(`location.pathname==='/login'`, 'logout');
  await go('/financeiro');
  await wait(`location.pathname==='/login' && !!document.querySelector('input[type=password]')`, 'protected route after logout');
  await submit(process.env.QA_USER_PASSWORD);
  await ready('/dashboard');
  await evaluateCdp(client, `(() => {
    const key = Object.keys(localStorage).find(key => /^sb-.+-auth-token$/.test(key));
    if (!key) return false;
    const session = JSON.parse(localStorage.getItem(key));
    session.expires_at = 1;
    session.refresh_token = 'qa-intentionally-invalid-expired-token';
    localStorage.setItem(key, JSON.stringify(session));
    return true;
  })()`);
  await go('/financeiro');
  await wait(`location.pathname==='/login' && !!document.querySelector('input[type=password]')`, 'expired session rejected');
  await client.send('Emulation.setDeviceMetricsOverride', { width:390,height:844,deviceScaleFactor:1,mobile:true });
  await submit(process.env.QA_USER_PASSWORD);
  await ready('/dashboard');
  assert.equal(countPasswordRequests(), 4);
  console.log('PWA_SESSION_GUARD_PASS logout=ok protected_route=ok expired_refresh=rejected mobile_recovery=one_submission');
} finally {
  client?.close();
  server.close();
  server.closeAllConnections();
  if (chrome?.child) {
    stopOwnedProcessTree(chrome.child);
    chrome.child.kill();
    chrome.child.unref();
  }
}
