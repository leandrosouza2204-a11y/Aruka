import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const base='http://127.0.0.1:5181';
if (process.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54321' || process.env.QA_USER_EMAIL !== 'qa.local@aruka.test' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_SYNTHETIC_QA_REQUIRED');
const output='reports/global-light-premium/screenshots/c04'; mkdirSync(output,{recursive:true});
const port=20000+Math.floor(Math.random()*20000); const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-extensions','--disable-background-networking','--disable-gpu','--disable-gpu-sandbox','--disable-software-rasterizer','--no-first-run',`--user-data-dir=C:/Projetos/ConsultoriaFitness/.dashboard-qa/chrome-c02-${process.pid}`,`--remote-debugging-port=${port}`,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try {
  for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${port}/json/version`)).ok)break;}catch{} await sleep(250);}
  const target=await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl); await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  let id=0; const pending=new Map(); ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}});
  ws.addEventListener('close', e=>{ for(const p of pending.values()) p.reject(Error('CDP closed: '+e.code+' '+e.reason)); });
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}))});
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
  const wait=async(expr,ms=20000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await ev(`Boolean(${expr})`))return;await sleep(250)}throw Error(`Timeout: ${expr}`)};
  const viewport=async(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
  const snap=async(name,selector)=>{await ev('window.scrollTo(0,0)');await sleep(250);let opts={format:'png',fromSurface:true};if(selector){const box=await ev(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()`);if(!box)throw Error(`missing ${selector}`);opts.clip=box;}const p=await send('Page.captureScreenshot',opts);writeFileSync(join(output,name),Buffer.from(p.data,'base64'))};
  const styles=()=>ev(`(()=>{const c=s=>getComputedStyle(document.querySelector(s));return {theme:document.body.dataset.theme,bg:c('.dashboard-analytics').backgroundColor,surface:c('.analytics-kpi').backgroundColor,text:c('.analytics-kpi strong').color,action:c('.analytics-header select').backgroundColor,values:[...document.querySelectorAll('.analytics-kpi strong')].map(e=>e.textContent.trim()),url:location.href}})()`);
  const toggle=async()=>{await ev(`document.querySelector('.app-sidebar-toggle').click()`);await wait(`document.querySelector('.app-sidebar-menu-item')`);await ev(`[...document.querySelectorAll('.app-sidebar-menu-item')].find(x=>/Modo (claro|escuro)/.test(x.textContent)).click()`);await sleep(1800)};
  await send('Page.enable');await send('Runtime.enable');await viewport(1440,900);await send('Page.navigate',{url:base+'/login'});await wait(`document.querySelector('input[type=email]') && document.querySelector('input[type=password]')`,60000);await sleep(1500);
  await ev(`(()=>{const set=(el,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};set(document.querySelector('input[type=email]'),${JSON.stringify(process.env.QA_USER_EMAIL)});set(document.querySelector('input[type=password]'),${JSON.stringify(process.env.QA_USER_PASSWORD)});document.querySelector('button[type=submit]').click()})()`);
  await wait(`location.pathname==='/dashboard' && document.querySelector('.analytics-kpi')`,60000);await wait(`![...document.querySelectorAll('.analytics-kpi strong')].some(e=>e.textContent.trim()==='…')`,30000);await sleep(2000);
  await ev(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Agora nao') || {click(){}}).click()`);await sleep(2000);
  await wait(`document.body.innerText.includes('Dashboard QA')`,30000);
  const account=await ev(`document.body.innerText.includes('Dashboard QA')`);if(!account)throw Error('FIXTURE_DATASET_NOT_CONFIRMED');


 await ev(`document.querySelector('.app-sidebar-link[href="/treinos"]').click()`);await wait(`document.querySelector('[data-testid="treino-template-open"]')`);await sleep(3000);if(await ev(`document.body.dataset.theme`)!=='light')await toggle();await viewport(390,844);await sleep(4000);
 const promptBefore=await ev(`Boolean(document.querySelector('[data-testid="pwa-install-prompt"]'))`);
 if(promptBefore){await ev(`(()=>{const e=document.createElement('div');e.id='qa-alert-dialog';e.setAttribute('role','alertdialog');e.setAttribute('aria-modal','true');document.body.appendChild(e)})()`);await wait(`!document.querySelector('[data-testid="pwa-install-prompt"]')`);await ev(`document.querySelector('#qa-alert-dialog').remove()`);await wait(`document.querySelector('[data-testid="pwa-install-prompt"]')`)}
 await snap('treinos-light-mobile-refined.png');
 assert.equal(await ev(`document.querySelector('[data-testid="treinos-more-filters"]').getAttribute('aria-expanded')`),'false');
 await ev(`document.querySelector('[data-testid="treinos-more-filters"]').click()`);await snap('treinos-filtros-open.png');
 assert.equal(await ev(`document.querySelector('[data-testid="treinos-more-filters"]').getAttribute('aria-expanded')`),'true');
 await ev(`document.querySelector('[data-testid="treinos-more-filters"]').click()`);
 await ev(`document.querySelector('[data-testid="treino-template-open"]').click()`);await wait(`document.querySelector('[data-testid="treino-template-modal"]')`);await sleep(500);assert.equal(await ev(`Boolean(document.querySelector('[data-testid="pwa-install-prompt"]'))`),false);await snap('assistente-light-mobile.png');
 const steps=[];
 for(let i=0;i<4;i++){
  steps.push(await ev(`document.querySelector('.treino-template-step').textContent.trim()`));
  if(i<2){await ev(`document.querySelector('[data-testid="treino-template-choice"]').click()`)}
  if(i===2){await wait(`document.querySelector('[data-testid="treino-template-card"]')`,30000);await ev(`document.querySelector('[data-testid="treino-template-card"]').click()`)}
  if(i===3){await snap('assistente-destino-mobile.png');await wait(`document.querySelector('[data-testid="treino-template-aluno"]').options.length>1`,30000);await ev(`(()=>{let e=document.querySelector('[data-testid="treino-template-aluno"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,e.options[1].value);e.dispatchEvent(new Event('change',{bubbles:true}))})()`)}
  await sleep(500);await ev(`([...document.querySelectorAll('.treino-template-footer button')].find(x=>x.textContent.includes('Continuar'))).click()`);await sleep(500);
 }
 steps.push(await ev(`document.querySelector('.treino-template-step').textContent.trim()`));
 await snap('assistente-light-confirmacao.png');
 assert.equal(await ev(`!!document.querySelector('[data-testid="treino-template-generate"]')`),true);
 await ev(`document.querySelector('[aria-label="Fechar assistente de modelos"]').click()`);await wait(`!document.querySelector('[data-testid="treino-template-modal"]')`);if(promptBefore)await wait(`document.querySelector('[data-testid="pwa-install-prompt"]')`);
 writeFileSync(join(output,'results-wizard.json'),JSON.stringify({steps,finalSave:false,promptBefore,promptHiddenWhileOpen:true,promptRestored:promptBefore,simulatedAlertDialogChecked:promptBefore},null,2));
 console.log('C04_WIZARD_STEPS_PASS',JSON.stringify(steps));
}finally{if(ws)ws.close();chrome.kill()}
