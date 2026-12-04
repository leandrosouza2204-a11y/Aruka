import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const port=20000+Math.floor(Math.random()*20000);
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-extensions','--disable-background-networking','--disable-gpu','--no-first-run','--user-data-dir=C:/Projetos/ConsultoriaFitness/.dashboard-qa/chrome-c08-12908',`--remote-debugging-port=${port}`,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;
try {
  for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${port}/json/version`)).ok)break}catch{}await sleep(250)}
  const target=await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
  let id=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;const timer=setTimeout(()=>{pending.delete(n);reject(Error(`CDP timeout: ${method}`))},20000);pending.set(n,{resolve:x=>{clearTimeout(timer);resolve(x)},reject:e=>{clearTimeout(timer);reject(e)}});ws.send(JSON.stringify({id:n,method,params}))});
  const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*']});await send('Page.navigate',{url:'http://127.0.0.1:5182/login'});
  const end=Date.now()+15000;let result;while(Date.now()<end){result=await ev(`(async()=>({manifest:document.querySelector('link[rel="manifest"]')?.getAttribute('href')||null,registration:!!(await navigator.serviceWorker.getRegistration()),controller:!!navigator.serviceWorker.controller}))()`);if(result.manifest)break;await sleep(500)}
  assert(result.manifest,'production preview manifest unavailable');result.authenticatedWorker='NOT_VALIDATED: registration is mounted in the authenticated professional shell; build targets remote backend';
  writeFileSync('reports/global-light-premium/c10/pwa-results.json',JSON.stringify(result,null,2));console.log('C10_PWA_PREVIEW_PARTIAL');
}finally{if(ws)ws.close();chrome.kill()}
