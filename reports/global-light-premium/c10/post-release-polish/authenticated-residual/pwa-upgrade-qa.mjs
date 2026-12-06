import { createServer } from 'node:http';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';

if (process.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54321' || process.env.QA_USER_EMAIL !== 'qa.local@aruka.test' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_QA_REQUIRED');
let version = 'A';
const roots = { A: '.dashboard-qa-pwa-a/dist', B: '.dashboard-qa-pwa-b', C: '.dashboard-qa-pwa-b' };
const mime = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webp':'image/webp', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json', '.woff2':'font/woff2' };
const server = createServer((req,res) => {
  const path = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if (path.includes('..')) { res.writeHead(400); res.end(); return; }
  let f=join(roots[version],normalize(path).replace(/^[/\\]+/,''));
  if (!existsSync(f) || path === '/') f=join(roots[version],'index.html');
  try { let body=readFileSync(f); if (path==='/sw.js' && version==='C') body=Buffer.concat([body,Buffer.from('\n// local-upgrade-cycle-C\n')]); res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream','Cache-Control':'no-store'}); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise(r=>server.listen(5199,'127.0.0.1',r));
const port=21000+Math.floor(Math.random()*10000), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-gpu',`--user-data-dir=C:/Projetos/ConsultoriaFitness/.dashboard-qa/chrome-pwa-upgrade-${port}`,`--remote-debugging-port=${port}`,'about:blank'],{stdio:'ignore',windowsHide:true}); let ws;
try {
  for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${port}/json/version`)).ok)break}catch{}await sleep(250)}
  const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl); await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j}); let id=0; const pending=new Map();
  let acceptDialog=true;
  const onMessage=e=>{const m=JSON.parse(e.data);if(m.method==='Page.javascriptDialogOpening')void send('Page.handleJavaScriptDialog',{accept:acceptDialog});if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}};ws.onmessage=onMessage;
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))});
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
  const wait=async(expr,ms=90000)=>{const end=Date.now()+ms;while(Date.now()<end){try{if(await ev(`Boolean(${expr})`))return}catch{}await sleep(250)}throw Error(`Timeout: ${expr}`)};
  await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:'http://127.0.0.1:5199/login'});await wait(`document.querySelector('input[type=email]')`);
  await ev(`(()=>{const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};set(document.querySelector('input[type=email]'),${JSON.stringify(process.env.QA_USER_EMAIL)});set(document.querySelector('input[type=password]'),${JSON.stringify(process.env.QA_USER_PASSWORD)});document.querySelector('button[type=submit]').click()})()`);
  await wait(`location.pathname==='/dashboard' && document.querySelector('.analytics-kpi')`); await ev(`navigator.serviceWorker.ready`); await send('Page.reload'); await wait(`location.pathname==='/dashboard' && navigator.serviceWorker.controller`);
  await ev(`localStorage.setItem('consultoria-theme','dark');localStorage.setItem('consultoria-theme-version','1')`);await send('Page.reload');await wait(`location.pathname==='/dashboard' && document.body.dataset.theme==='dark'`);
  const bEntry=readFileSync(join(roots.B,'index.html'),'utf8').match(/src="([^"]+\.js)"/)[1];
  version='B'; await ev(`navigator.serviceWorker.getRegistration().then(r=>r.update())`);await wait(`document.querySelector('.pwa-panel-primary')?.textContent.includes('Atualizar')`);await ev(`document.querySelector('.pwa-panel-primary').click()`);await wait(`location.pathname==='/dashboard' && document.body.dataset.theme==='dark' && !!document.querySelector('script[src="${bEntry}"]') && !document.querySelector('.pwa-panel-primary')`,120000);
  const afterB=await ev(`({path:location.pathname,theme:document.body.dataset.theme,controlled:!!navigator.serviceWorker.controller})`);assert(afterB.path==='/dashboard'&&afterB.theme==='dark'&&afterB.controlled);
  const beforeC=await ev(`performance.timeOrigin`);version='C';await ev(`navigator.serviceWorker.getRegistration().then(r=>r.update())`);await wait(`document.querySelector('.pwa-panel-primary')?.textContent.includes('Atualizar')`);acceptDialog=false;await ev(`document.querySelector('.pwa-panel-primary').click()`);assert.equal(await ev('performance.timeOrigin'),beforeC);assert(await ev(`!!document.querySelector('.pwa-panel-primary')`));acceptDialog=true;await ev(`document.querySelector('.pwa-panel-primary').click()`);await sleep(3000);console.log('C_DIAGNOSTIC',JSON.stringify(await ev(`navigator.serviceWorker.getRegistration().then(r=>({timeOrigin:performance.timeOrigin,path:location.pathname,button:document.querySelector('.pwa-panel-primary')?.textContent,description:document.querySelector('#pwa-panel-description')?.textContent,waiting:r.waiting?.state,active:r.active?.state,controller:!!navigator.serviceWorker.controller}))`)));await wait(`performance.timeOrigin!==${beforeC} && location.pathname==='/dashboard' && document.body.dataset.theme==='dark' && !document.querySelector('.pwa-panel-primary')`,30000);
  ws.close();await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);const reopened=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();ws=new WebSocket(reopened.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=onMessage;await send('Page.enable');await send('Runtime.enable');await send('Page.navigate',{url:'http://127.0.0.1:5199/dashboard'});await wait(`location.pathname==='/dashboard' && document.body.dataset.theme==='dark' && document.querySelector('.analytics-kpi')`);await sleep(2000);const final=await ev(`({path:location.pathname,theme:document.body.dataset.theme,controlled:!!navigator.serviceWorker.controller,prompt:!!document.querySelector('.pwa-panel-primary')})`);assert(final.path==='/dashboard'&&final.theme==='dark'&&final.controlled&&!final.prompt);
  writeFileSync('reports/global-light-premium/c10/post-release-polish/authenticated-residual/pwa-upgrade-results.json',JSON.stringify({aToB:'PASS',bToC:'PASS',cancelConfirmation:'PASS',syntheticQaSession:'PRESERVED',theme:'PRESERVED',reopenSimulation:'BROWSER_TAB_CLOSED_AND_REOPENED',physicalAndroid:'NOT_TESTED',afterB,final},null,2));console.log('PWA_UPGRADE_PASS');
} finally { if(ws)ws.close();chrome.kill();server.close(); }
