import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

if (process.env.VITE_SUPABASE_URL !== 'http://127.0.0.1:54321' || process.env.QA_USER_EMAIL !== 'qa.local@aruka.test' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_SYNTHETIC_QA_REQUIRED');
const port=20000+Math.floor(Math.random()*20000), base='http://127.0.0.1:5181';
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-extensions','--disable-background-networking','--disable-gpu','--no-first-run','--user-data-dir=C:/Projetos/ConsultoriaFitness/.dashboard-qa/chrome-c08-12908',`--remote-debugging-port=${port}`,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)); let ws;
try {
  for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${port}/json/version`)).ok)break}catch{} await sleep(250)}
  const target=await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  let id=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;const timer=setTimeout(()=>{pending.delete(n);reject(Error(`CDP timeout: ${method}`))},20000);pending.set(n,{resolve:x=>{clearTimeout(timer);resolve(x)},reject:e=>{clearTimeout(timer);reject(e)}});ws.send(JSON.stringify({id:n,method,params}))});
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
  const wait=async(expr,ms=60000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await ev(`Boolean(${expr})`))return;await sleep(250)}throw Error(`Timeout: ${expr}`)};
  const viewport=async(width,height=900)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});await ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')};
  await send('Page.enable');await send('Runtime.enable');await viewport(1440);await send('Page.navigate',{url:base+'/login'});await wait(`document.querySelector('input[type=email]')`);
  await ev(`(()=>{const set=(e,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))};set(document.querySelector('input[type=email]'),${JSON.stringify(process.env.QA_USER_EMAIL)});set(document.querySelector('input[type=password]'),${JSON.stringify(process.env.QA_USER_PASSWORD)});document.querySelector('button[type=submit]').click()})()`);
  await wait(`location.pathname==='/dashboard'&&document.querySelector('.analytics-kpi')`);await wait(`document.querySelector('.app-sidebar-link[href="/agenda"]')`);
  if(process.argv.includes('--finance')){
    const checks=[], totals={};
    for(const theme of ['light','dark']){
      await ev(`localStorage.setItem('consultoria-theme',${JSON.stringify(theme)});localStorage.setItem('consultoria-theme-version','1')`);
      await viewport(1440,900);await send('Page.navigate',{url:base+'/financeiro'});await wait(`document.body.dataset.theme===${JSON.stringify(theme)}&&document.querySelectorAll('.financeiro-summary-value').length===5`);await wait(`document.querySelector('.professional-sidebar-collapse')`);if(await ev(`document.body.classList.contains('professional-sidebar-collapsed')`)){await ev(`document.querySelector('.professional-sidebar-collapse').click()`);await wait(`!document.body.classList.contains('professional-sidebar-collapsed')`)}await sleep(3000);
      totals[theme]=await ev(`[...document.querySelectorAll('.financeiro-summary-value')].map(e=>e.textContent.trim())`);
      for(const width of [1280,1366,1440]){
        await viewport(width,900);await sleep(300);
        const m=await ev(`(()=>{const cards=[...document.querySelectorAll('.financeiro-summary-card')].map(e=>{const r=e.getBoundingClientRect(),v=e.querySelector('.financeiro-summary-value');return {top:r.top,valueFits:v.scrollWidth<=v.clientWidth+1}}),t=document.querySelector('.financeiro-table');if(!t)return null;const before=t.scrollLeft;t.scrollLeft=t.scrollWidth;return {sidebarCollapsed:document.body.classList.contains('professional-sidebar-collapsed'),client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,cards,table:{client:t.clientWidth,scroll:t.scrollWidth,scrollLeft:t.scrollLeft,before,overflow:getComputedStyle(t).overflowX}}})()`);
        assert(m&&m.scroll<=m.client+1&&m.cards.length===5&&m.cards.every(x=>x.valueFits));if(m.table.scroll>m.table.client+1)assert(m.table.scrollLeft>0,`table scroll ${theme} ${width}`);checks.push({theme,width,...m});
      }
    }
    assert.deepEqual(totals.light,totals.dark,'finance indicators differ between themes');mkdirSync('reports/global-light-premium/c10',{recursive:true});writeFileSync('reports/global-light-premium/c10/finance-results.json',JSON.stringify({indicatorsEquivalent:true,checks},null,2));console.log('C10_FINANCE_PASS');
  }else if(process.argv.includes('--journeys')){
    const journeys={};
    for(const path of ['/agenda','/alunos']){
      await send('Page.navigate',{url:base+'/dashboard'});await wait(`document.querySelector(${JSON.stringify('.dashboard-analytics a[href="'+path+'"]')})`);await ev(`document.querySelector(${JSON.stringify('.dashboard-analytics a[href="'+path+'"]')}).click()`);await wait(`location.pathname===${JSON.stringify(path)}`);journeys['dashboard->'+path]='PASS';
    }
    for(const [action,path] of [['training','/treinos'],['assessment','/avaliacoes'],['financial','/financeiro']]){
      await send('Page.navigate',{url:base+'/alunos'});await wait(`document.querySelector('[data-testid="aluno-action-details"]')`);await ev(`document.querySelector('[data-testid="aluno-action-details"]').click()`);await wait(`document.querySelector('[data-testid="student-action-${action}"]')`);await ev(`document.querySelector('[data-testid="student-action-${action}"]').click()`);await wait(`location.pathname===${JSON.stringify(path)}&&new URLSearchParams(location.search).has('alunoId')`);journeys['alunos->'+path]='PASS';
    }
    await wait(`document.querySelector('.app-sidebar-link[href="/gestao-inteligente"]')`);await ev(`document.querySelector('.app-sidebar-link[href="/gestao-inteligente"]').click()`);await wait(`location.pathname==='/gestao-inteligente'`);journeys['financeiro->gestao']='PASS';
    await ev('history.back()');await wait(`location.pathname==='/financeiro'`);journeys.browserBack='PASS';
    mkdirSync('reports/global-light-premium/c10',{recursive:true});writeFileSync('reports/global-light-premium/c10/journey-results.json',JSON.stringify(journeys,null,2));console.log('C10_JOURNEYS_PASS');
  }else{
  const routes=[['/dashboard','.dashboard-analytics'],['/agenda','.agenda-page'],['/alunos','.alunos-page'],['/treinos','.treinos-page'],['/exercicios','.exercise-library-page'],['/avaliacoes','.avaliacoes-page'],['/financeiro','.financeiro-page'],['/gestao-inteligente','.smart-management-page'],['/planos','.planos-page'],['/alterar-senha','.professional-account-page']];
  const result={routes:{},widths:[],navigation:{},pwa:{}};
  for(const theme of ['light','dark']){
    await ev(`localStorage.setItem('consultoria-theme',${JSON.stringify(theme)});localStorage.setItem('consultoria-theme-version','1')`);
    for(const [path,selector] of routes){console.log('C10_ROUTE',theme,path);await send('Page.navigate',{url:base+path});await wait(`document.body.dataset.theme===${JSON.stringify(theme)}&&location.pathname===${JSON.stringify(path)}&&document.querySelector(${JSON.stringify(selector)})`);await wait(`document.querySelector('.app-sidebar-link[href="/agenda"]')`);const check=await ev(`(()=>({theme:document.body.dataset.theme,scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}))()`);assert(check.scroll<=check.client+1,`${theme} ${path} document overflow`);result.routes[`${theme} ${path}`]='PASS'}
  }
  await ev(`localStorage.setItem('consultoria-theme','light')`);await send('Page.navigate',{url:base+'/dashboard'});await wait(`document.body.dataset.theme==='light'&&document.querySelector('.analytics-kpi')`);await wait(`document.querySelector('.app-sidebar-link[href="/agenda"]')`);
  for(const width of [320,360,390,430,768,1024,1366,1440,1920]){await viewport(width);await sleep(400);const x=await ev(`({width:innerWidth,scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,nav:[...document.querySelectorAll('.mobile-bottom-nav-item')].map(e=>e.textContent.trim())})`);assert(x.scroll<=x.client+1,`dashboard overflow ${width}`);if(width<768)assert.deepEqual(x.nav,['Início','Agenda','Alunos','Financeiro','Mais']);result.widths.push(x)}
  await viewport(390,844);await send('Page.navigate',{url:base+'/treinos'});await wait(`location.pathname==='/treinos'&&document.querySelector('.treinos-page')`);await wait(`document.querySelector('.mobile-bottom-nav-item[href="/agenda"]')`);result.navigation.mobile=await ev(`[...document.querySelectorAll('.mobile-bottom-nav-item')].map(e=>({text:e.textContent.trim(),current:e.getAttribute('aria-current')}))`);
  await send('Page.reload');await wait(`location.pathname==='/treinos'&&document.querySelector('.treinos-page')`);result.navigation.reload='PASS';
  result.pwa=await ev(`(async()=>({manifest:!!document.querySelector('link[rel="manifest"]'),serviceWorkerSupported:'serviceWorker' in navigator,registration:'serviceWorker' in navigator?!!(await navigator.serviceWorker.getRegistration()):false,theme:document.body.dataset.theme}))()`);
  mkdirSync('reports/global-light-premium/c10',{recursive:true});writeFileSync('reports/global-light-premium/c10/integrated-results.json',JSON.stringify(result,null,2));console.log('C10_INTEGRATED_PASS');
  }
}finally{if(ws)ws.close();chrome.kill()}
