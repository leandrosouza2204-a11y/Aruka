import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const base='https://www.aruka.com.br',mode=process.argv[2]||'baseline';
if(mode==='product'&&(process.env.VITE_SUPABASE_URL!=='http://127.0.0.1:54321'||process.env.QA_USER_EMAIL!=='qa.local@aruka.test'||!process.env.QA_USER_PASSWORD))throw Error('LOCAL_SYNTHETIC_QA_REQUIRED');
const port=20000+Math.floor(Math.random()*20000),out='reports/global-light-premium/c10/post-release-polish/authenticated-residual/r7-public-smoke';mkdirSync(out,{recursive:true});
const chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--no-sandbox','--disable-extensions','--disable-background-networking','--disable-gpu','--no-first-run','--user-data-dir=C:/Projetos/ConsultoriaFitness/.dashboard-qa/chrome-t6-public-smoke',`--remote-debugging-port=${port}`,'about:blank'],{stdio:'ignore',windowsHide:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;
try{
 for(let i=0;i<80;i++){try{if((await fetch(`http://127.0.0.1:${port}/json/version`)).ok)break}catch{}await sleep(250)}
 const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let id=0;const pending=new Map(),browserErrors=[];ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')browserErrors.push('exception');if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')browserErrors.push('console.error');if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id,t=setTimeout(()=>{pending.delete(n);reject(Error('CDP timeout '+method))},20000);pending.set(n,{resolve:x=>{clearTimeout(t);resolve(x)},reject:e=>{clearTimeout(t);reject(e)}});ws.send(JSON.stringify({id:n,method,params}))});
 const ev=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
 const wait=async(expr,ms=60000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await ev(`Boolean(${expr})`))return;await sleep(250)}throw Error('Timeout '+expr)};
 const viewport=async(width,height)=>{await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});await ev('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')};
 const capture=async(path,full=false,format='png',clipScrollbar=false)=>{await ev('scrollTo(0,0)');await sleep(400);let options={format,fromSurface:true};if(format==='webp')options.quality=88;if(full){const m=await send('Page.getLayoutMetrics');options.captureBeyondViewport=true;options.clip={x:0,y:0,width:m.cssContentSize.width,height:m.cssContentSize.height,scale:1}}else if(clipScrollbar){const m=await ev(`({width:document.documentElement.clientWidth,height:innerHeight})`);options.clip={x:0,y:0,...m,scale:1}}const p=await send('Page.captureScreenshot',options);writeFileSync(path,Buffer.from(p.data,'base64'))};
 await send('Page.enable');await send('Runtime.enable');
 const results=[];
 for(const [path,selector] of [['/','.landing-premium h1'],['/login','input[type=email]'],['/sobre','.about-page'],['/politica-privacidade','main'],['/termos-de-uso','main']]){await send('Page.navigate',{url:base+path});await wait(`location.pathname===${JSON.stringify(path)} && document.querySelector(${JSON.stringify(selector)})`);await sleep(500);results.push({path,loaded:true})}
 assert.equal(browserErrors.length,0,'critical browser errors');writeFileSync('reports/global-light-premium/c10/post-release-polish/table-refinement/t6-public-smoke/routes.json',JSON.stringify({routes:results,browserErrors:browserErrors.length},null,2));console.log('T6_PUBLIC_ROUTES_PASS');
}finally{if(ws)ws.close();chrome.kill()}