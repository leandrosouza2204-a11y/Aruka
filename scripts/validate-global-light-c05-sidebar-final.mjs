import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const base='http://127.0.0.1:5181';
if (process.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54321' || process.env.QA_USER_EMAIL !== 'qa.local@aruka.test' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_SYNTHETIC_QA_REQUIRED');
const output='reports/global-light-premium/screenshots/c05'; mkdirSync(output,{recursive:true});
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


 const results={cases:[],mobile:[],breakpoint:'At 1024px the existing responsive horizontal navigation applies; collapse is unavailable.',limitations:['Trackpad hardware and physical mobile devices were not tested; wheel input is emulated.']};
 const getMetrics=()=>ev(`(()=>{const n=document.querySelector('.app-sidebar-primary-nav'),p=document.querySelector('.app-sidebar-link[href="/planos"]'),s=document.querySelector('.app-sidebar');const nr=n.getBoundingClientRect(),pr=p.getBoundingClientRect();return {theme:document.body.dataset.theme,collapsed:document.body.classList.contains('professional-sidebar-collapsed'),width:innerWidth,height:innerHeight,navClient:n.clientHeight,navScroll:n.scrollHeight,top:n.scrollTop,overflow:getComputedStyle(n).overflowY,navTop:nr.top,navBottom:nr.bottom,planTop:pr.top,planBottom:pr.bottom,documentClient:document.documentElement.clientWidth,documentScroll:document.documentElement.scrollWidth,sidebarRight:s.getBoundingClientRect().right}})()`);
 await wait(`document.querySelector('.app-sidebar-link[href="/planos"]')`,60000);
 for(const theme of ['dark','light']){
  if(await ev(`document.body.dataset.theme`)!==theme)await toggle();
  for(const collapsed of [false,true]){
   const current=await ev(`document.body.classList.contains('professional-sidebar-collapsed')`);if(current!==collapsed){await ev(`document.querySelector('.professional-sidebar-collapse').click()`);await sleep(400)}
   for(const [w,h] of [[1920,1080],[1440,900],[1366,768],[1280,720],[1280,600]]){
    await viewport(w,h);await sleep(300);await ev(`document.querySelector('.app-sidebar-primary-nav').scrollTop=0`);let m=await getMetrics();assert.equal(m.overflow,'auto');assert.ok(m.documentScroll<=m.documentClient+1);
    if(m.navScroll>m.navClient+1){await ev(`document.querySelector('.app-sidebar-primary-nav').scrollTop=9999`);let after=await getMetrics();assert.ok(after.top>0);assert.ok(after.planTop>=after.navTop-1&&after.planBottom<=after.navBottom+1);await ev(`document.querySelector('.app-sidebar-link[href="/planos"]').focus()`);after=await getMetrics();assert.ok(after.planTop>=after.navTop-1&&after.planBottom<=after.navBottom+1);m.scrolled=after.top;await ev(`document.querySelector('.app-sidebar-primary-nav').scrollTop=0`);assert.equal((await getMetrics()).top,0)}
    results.cases.push(m);if(w===1280&&h===720){await ev(`document.querySelector('.app-sidebar-primary-nav').scrollTop=9999`);await snap(`sidebar-after-${theme}-${collapsed?'collapsed':'expanded'}.png`)}
   }
  }
 }
 await viewport(1280,720);if(await ev(`document.body.classList.contains('professional-sidebar-collapsed')`))await ev(`document.querySelector('.professional-sidebar-collapse').click()`);await ev(`document.querySelector('.app-sidebar-link[href="/planos"]').scrollIntoView({block:'nearest'})`);await ev(`document.querySelector('.app-sidebar-link[href="/planos"]').click()`);await wait(`location.pathname==='/planos'`,60000);await wait(`document.querySelector('.app-sidebar-link[href="/planos"]').classList.contains('app-sidebar-link-active')`,30000);results.planosSidebarNavigation='PASS';
 await viewport(1024,768);await sleep(300);results.breakpoint1024=await ev(`({position:getComputedStyle(document.querySelector('.app-sidebar')).position,navDirection:getComputedStyle(document.querySelector('.app-sidebar-primary-nav')).flexDirection,collapse:getComputedStyle(document.querySelector('.professional-sidebar-collapse')).display})`);
 for(const width of [320,360,390,430]){await viewport(width,844);await sleep(300);const data=await ev(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,labels:[...document.querySelectorAll('.mobile-bottom-nav button,.mobile-bottom-nav a')].map(e=>e.textContent.trim())})`);assert.ok(data.scroll<=data.client+1);results.mobile.push({width,...data})}
 await viewport(390,844);await ev(`([...document.querySelectorAll('.mobile-bottom-nav button')].find(e=>e.textContent.includes('Mais'))).click()`);await wait(`document.querySelector('.mobile-more-panel')`);await snap('sidebar-mobile-mais.png');await ev(`document.querySelector('.mobile-more-list').scrollTop=9999`);await ev(`document.querySelector('[aria-label="Fechar menu Mais"]').click()`);await wait(`!document.querySelector('.mobile-more-panel')`);results.mobileMoreOpenScrollClose='PASS';
 writeFileSync(join(output,'sidebar-final-results.json'),JSON.stringify(results,null,2));console.log('C05_SIDEBAR_MATRIX_PASS');
}finally{if(ws)ws.close();chrome.kill()}
