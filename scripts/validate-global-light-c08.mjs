import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const base='http://127.0.0.1:5181';
if (process.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54321' || process.env.QA_USER_EMAIL !== 'qa.local@aruka.test' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_SYNTHETIC_QA_REQUIRED');
const output='reports/global-light-premium/screenshots/c08'; mkdirSync(output,{recursive:true});
const port=20000+Math.floor(Math.random()*20000); const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-extensions','--disable-background-networking','--disable-gpu','--disable-gpu-sandbox','--disable-software-rasterizer','--no-first-run',`--user-data-dir=C:/Projetos/ConsultoriaFitness/.dashboard-qa/chrome-c08-${process.pid}`,`--remote-debugging-port=${port}`,'about:blank'],{stdio:'ignore',windowsHide:true});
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


 const phase=process.argv[2]||'baseline';const results={fixture:'browser-intercepted synthetic admin; not a permission test'};
 const mock=`(()=>{const original=window.fetch;window.fetch=async(input,init={})=>{const u=String(typeof input==='string'?input:input.url),method=String(init.method||input?.method||'GET').toUpperCase();const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json'}});if(u.includes('/rest/v1/perfis')&&method==='GET')return json({id:'qa',user_id:'00000000-0000-0000-0000-000000000001',nome:'Admin QA',email:'admin@example.invalid',role:'admin',tipo_acesso:'admin',status:'ativo'});if(u.includes('/rest/v1/rpc/admin_listar_usuarios'))return json([{user_id:'00000000-0000-0000-0000-000000000002',nome:'Pessoa Sintética QA',email:'pessoa@example.invalid',role:'user',tipo_acesso:'beta',status:'ativo',assinatura_plano:'Mensal',assinatura_status:'ativo',data_vencimento:'2027-01-10'},{user_id:'00000000-0000-0000-0000-000000000003',nome:'Conta Pendente QA',email:'pendente@example.invalid',role:'user',tipo_acesso:'pendente',status:'ativo'}]);if(u.includes('/rest/v1/rpc/admin_listar_logs'))return json([{id:'qa-log-1',admin_user_id:'00000000-0000-0000-0000-000000000001',admin_nome:'Admin QA',admin_email:'admin@example.invalid',target_user_id:'00000000-0000-0000-0000-000000000002',target_nome:'Pessoa Sintética QA',target_email:'pessoa@example.invalid',acao:'alterar_perfil',entidade:'perfil',entidade_id:'QA-001',dados_anteriores:{status:'pendente'},dados_novos:{status:'ativo'},user_agent:'QA Browser',created_at:'2026-12-03T12:00:00Z'}]);if(u.includes('/rest/v1/rpc/admin_')||u.includes('/functions/v1/'))return json({message:'QA_BLOCKED'},403);return original(input,init)};})()`;
 await send('Page.addScriptToEvaluateOnNewDocument',{source:mock});
 for(const [name,path,selector,ready] of [['usuarios','/admin/usuarios','.admin-users-page','.admin-users-page .admin-user-card'],['logs','/admin/logs','.admin-logs-page','.admin-logs-page .admin-log-card']]) {
  await viewport(1440,900);await send('Page.navigate',{url:base+path});await wait(`document.querySelector('${selector}')`,60000);await wait(`document.querySelector('${ready}')`,60000);results[name]={};
  for(const theme of ['dark','light']){if(await ev('document.body.dataset.theme')!==theme)await toggle();await viewport(1440,900);await wait(`document.querySelector('${ready}')`);results[name][theme]=await ev(`document.querySelector('${selector}').innerText`);await snap(`${phase}-${name}-${theme}-desktop.png`);await viewport(390,844);await ev(`([...document.querySelectorAll('button')].find(e=>e.textContent.trim()==='Agora nao')||{click(){}}).click()`);await snap(`${phase}-${name}-${theme}-mobile.png`);await viewport(1440,900)}
  if(phase==='candidate'){results[name].widths=[];for(const width of [1920,1440,1366,1280,1024,768,430,390,360,320]){await viewport(width,900);const m=await ev(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`);assert(m.scroll<=m.client+1,name+' overflow '+width);results[name].widths.push({width,...m})}}
 }
 writeFileSync(join(output,phase+'-results.json'),JSON.stringify(results,null,2));console.log('C08_'+phase.toUpperCase()+'_PASS');
}finally{if(ws)ws.close();chrome.kill()}
