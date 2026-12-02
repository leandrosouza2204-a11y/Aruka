import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadQaEnvFile } from '../../scripts/lib/qa-environment-guard.mjs';
import { startViteQaServer, startChromeQa, getCdpWebSocketUrl, createCdpClient, evaluateCdp, sleep } from '../../scripts/lib/browser-qa-runtime.mjs';
import { stopOwnedProcessTree } from '../../scripts/lib/qa-process-cleanup.mjs';

loadQaEnvFile();
const url = new URL(process.env.VITE_SUPABASE_URL || '');
if (url.protocol !== 'http:' || !['localhost','127.0.0.1'].includes(url.hostname) || url.port !== '54321' || process.env.QA_USER_EMAIL !== 'qa.local@aruka.test' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_QA_GUARD_FAILED');
const anon = readFileSync('scripts/lib/local-supabase-runtime.mjs', 'utf8').match(/const DEFAULT_LOCAL_ANON_KEY\s*=\s*"([^"]+)"/)?.[1];
if (!anon) throw Error('LOCAL_KEY_MISSING');
const port = 18517, cdpPort = 19517;
const dir = join(process.env.TEMP || process.env.TMP, `aruka-hotfix-${process.pid}`);
let server, chrome, client;
async function wait(expression, label = expression) {
  for (let i=0;i<150;i++) { if (await evaluateCdp(client, expression)) return; await sleep(200); }
  throw Error(`QA_TIMEOUT ${label}`);
}

async function capture(file) {
  const image = await client.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(file, Buffer.from(image.data, 'base64'));
}
try {
  server = await startViteQaServer({ port, env: { VITE_SUPABASE_URL: url.origin, VITE_SUPABASE_ANON_KEY: anon } });
  chrome = await startChromeQa({ cdpPort, profileDir: dir });
  client = createCdpClient(await getCdpWebSocketUrl(cdpPort)); await client.ready;
  await client.send('Page.enable'); await client.send('Runtime.enable');
  await client.send('Page.navigate', { url: `${server.baseUrl}/login` });
  await wait(`!!document.querySelector('input[type="password"]')`);
  await evaluateCdp(client, `(() => { const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for (const [selector,value] of [['input[type="email"]',${JSON.stringify(process.env.QA_USER_EMAIL)}],['input[type="password"]',${JSON.stringify(process.env.QA_USER_PASSWORD)}]]) { const e=document.querySelector(selector); set.call(e,value); e.dispatchEvent(new Event('input',{bubbles:true})); } document.querySelector('button[type="submit"]').click(); return true; })()`);
  await wait(`!location.pathname.includes('/login')`);
  if (process.argv.includes('--dark')) {
    await evaluateCdp(client, `localStorage.setItem('consultoria-theme','dark')`);
    await client.send('Page.reload');
    await wait(`document.body.dataset.theme === 'dark' && !location.pathname.includes('/login')`, 'dark theme after reload');
  }
  await client.send('Page.navigate', { url: `${server.baseUrl}/contato-alunos` });
  await wait(`!!document.querySelector('.contact-settings-heading h1')`);
  await wait(`!document.querySelector('.contact-settings-state[role="status"]')`);
  const screenshots = '.dashboard-qa/hotfix-contact';
  mkdirSync(screenshots, { recursive: true });
  for (const [width,height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[390,844],[320,568]]) {
    await client.send('Emulation.setDeviceMetricsOverride', { width,height,deviceScaleFactor:1,mobile:width<=768 });
    await sleep(800); // Allow the existing sidebar width transition to finish after viewport changes.
    const metrics = await evaluateCdp(client, `(() => { const s=document.querySelector('.app-sidebar'), h=document.querySelector('.contact-settings-heading h1'), m=document.querySelector('.contact-settings-page'); const a=s?.getBoundingClientRect(), b=h?.getBoundingClientRect(), c=m?.getBoundingClientRect(); return { sidebarVisible:!!a && getComputedStyle(s).display!=='none' && a.width>0 && a.height>100, sidebarRight:a?.right, sidebarBottom:a?.bottom, titleTop:b?.top, titleLeft:b?.left, titleRight:b?.right, contentRight:c?.right, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, status:document.querySelector('.contact-settings-state')?.innerText || 'ready' }; })()`);
    await capture(`${screenshots}/contact-${width}.png`);
    console.log(JSON.stringify({ width,height,...metrics }));
    if (metrics.overflow > 1 || metrics.titleLeft < -1 || metrics.titleRight > width+1 || (metrics.sidebarVisible && metrics.titleTop < metrics.sidebarBottom-1 && metrics.titleLeft < metrics.sidebarRight-1)) throw Error('LAYOUT_FAILED');
  }
  await evaluateCdp(client, `document.querySelector('.pwa-panel-close')?.click()`);
  const evidence = 'reports/post-release-hotfix/screenshots';
  mkdirSync(evidence, { recursive: true });
  await capture(`${evidence}/contact-mobile-after.png`);
  const mobile = await evaluateCdp(client, `(() => {
    const form = document.querySelector('.contact-settings-form');
    const field = form.querySelector('#contact-email');
    for (const input of form.querySelectorAll('input[type=checkbox]')) if (input.checked) input.click();
    form.querySelectorAll('input[type=checkbox]')[1].click();
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
    set.call(field, 'invalid-address');
    field.dispatchEvent(new Event('input',{bubbles:true}));
    const button = form.querySelector('button[type=submit]');
    button.scrollIntoView({block:'center'});
    const rect = button.getBoundingClientRect();
    const clickable = document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2) === button;
    return {clickable, scrolled:window.scrollY>0};
  })()`);
  if (!mobile.clickable || !mobile.scrolled) throw Error('CONTACT_MOBILE_SCROLL_OR_HIT_TARGET');
  await evaluateCdp(client, `document.querySelector('.contact-settings-save').click()`);
  await wait(`document.querySelector('#contact-email')?.getAttribute('aria-invalid')==='true'`, 'invalid email is shown before any save');
  if (!(await evaluateCdp(client, `document.querySelector('.contact-settings-feedback')?.classList.contains('is-error')`))) throw Error('CONTACT_VALIDATION_FEEDBACK_NOT_ERROR');
  await evaluateCdp(client, `[...document.querySelectorAll('.mobile-bottom-nav-item')].find(button => button.textContent.trim()==='Mais').click()`);
  await wait(`!!document.querySelector('.mobile-more-item[href="/contato-alunos"]')`, 'mobile contact link');
  await evaluateCdp(client, `document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  await wait(`!document.querySelector('.mobile-more-item[href="/contato-alunos"]')`, 'mobile menu closed');
  await client.send('Emulation.setDeviceMetricsOverride', { width:1440,height:900,deviceScaleFactor:1,mobile:false });
  await sleep(400);
  await wait(`!!document.querySelector('.professional-sidebar-collapse') && !!document.querySelector('.app-sidebar-link')`, 'desktop navigation');
  await evaluateCdp(client, `document.querySelector('.professional-sidebar-collapse').click()`);
  await wait(`document.body.classList.contains('professional-sidebar-collapsed')`, 'sidebar collapsed');
  await sleep(400);
  const collapsed = await evaluateCdp(client, `(() => { const s=document.querySelector('.app-sidebar').getBoundingClientRect(); const h=document.querySelector('.contact-settings-heading h1').getBoundingClientRect(); const l=document.querySelector('.app-sidebar-link'); return {width:s.width, noOverlap:h.left>=s.right, labelled:!!l?.getAttribute('title')}; })()`);
  if (collapsed.width > 73 || !collapsed.noOverlap || !collapsed.labelled) throw Error('COLLAPSED_SIDEBAR_LAYOUT_FAILED');
  await capture(`${evidence}/contact-sidebar-collapsed.png`);
  await evaluateCdp(client, `document.querySelector('.professional-sidebar-collapse').click()`);
  await wait(`!document.body.classList.contains('professional-sidebar-collapsed')`, 'sidebar expanded');
  await sleep(400);
  await evaluateCdp(client, `document.querySelector('.app-sidebar-toggle').click()`);
  await wait(`document.querySelector('.app-sidebar-toggle')?.getAttribute('aria-expanded')==='true'`, 'account navigation expanded');
  await capture(`${evidence}/contact-desktop-menu-open.png`);
  const desktopMenu = await evaluateCdp(client, `(() => {
    const sidebar = document.querySelector('.app-sidebar').getBoundingClientRect();
    const heading = document.querySelector('.contact-settings-heading h1').getBoundingClientRect();
    return heading.left >= sidebar.right && document.documentElement.scrollWidth <= innerWidth;
  })()`);
  if (!desktopMenu) throw Error('CONTACT_DESKTOP_MENU_OVERLAP');
  await evaluateCdp(client, `document.querySelector('.app-sidebar-toggle').click()`);
  await wait(`document.querySelector('.app-sidebar-toggle')?.getAttribute('aria-expanded')==='false'`, 'account navigation closed');
  await capture(`${evidence}/contact-desktop-after.png`);
  await evaluateCdp(client, `document.querySelector('.app-sidebar a[href="/financeiro"]').click()`);
  await wait(`location.pathname==='/financeiro' && !!document.querySelector('h1')`, 'Financeiro after navigation');
  await evaluateCdp(client, `document.querySelector('.app-sidebar a[href="/contato-alunos"]').click()`);
  await wait(`location.pathname==='/contato-alunos' && !!document.querySelector('.contact-settings-form')`, 'contact after navigation');
  await client.send('Page.reload');
  await wait(`location.pathname==='/contato-alunos' && !!document.querySelector('.contact-settings-form')`, 'contact after reload');
  console.log('UI_CONTACT_LAYOUT_PASS widths=7 mobile_scroll=ok validation=ok mobile_menu=ok desktop_account_menu=ok adjacent_route=ok reload=ok');
} finally {
  client?.close();
  for (const child of [chrome?.child, server?.child].filter(Boolean)) {
    stopOwnedProcessTree(child);
    child.kill();
    child.stdout?.destroy();
    child.stderr?.destroy();
    child.unref();
  }
}
