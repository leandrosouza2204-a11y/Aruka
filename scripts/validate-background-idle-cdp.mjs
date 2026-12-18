import assert from "node:assert/strict";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { mkdtempSync } from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { createCdpClient, evaluateCdp, getCdpWebSocketUrl, startChromeQa, removeQaProfileDir, sleep } from "./lib/browser-qa-runtime.mjs";
import { stopOwnedProcessTree } from "./lib/qa-process-cleanup.mjs";

const root = resolve(import.meta.dirname, "..").replaceAll(String.fromCharCode(92), "/");
const port = 47449, cdpPort = 47450, origin = "http://127.0.0.1:" + port;
const harness = `
import React, {useEffect,useLayoutEffect} from "react";
import {createRoot} from "react-dom/client";
import {createPortal} from "react-dom";
import {MemoryRouter,Routes,Route,useLocation} from "react-router-dom";
import ProtectedRoute from "/src/auth/ProtectedRoute.jsx";
import ResumeSession from "/src/auth/ResumeSession.jsx";
import InviteAccessRoute from "/src/auth/InviteAccessRoute.jsx";
import PasswordRecoveryRoute from "/src/auth/PasswordRecoveryRoute.jsx";
import PwaExperienceManager from "/src/features/pwa/PwaExperienceManager.jsx";
import {writeLastActivity} from "/src/services/sessionActivity.js";
import {supabase} from "/src/services/supabase.js";
const params = new URLSearchParams(location.search);
// Seed each test once. Chromium may restore a frozen target by reloading its document.
if(params.has("run") && sessionStorage.getItem("qa-seeded-run")!==params.get("run")){
 if(params.has("age")) writeLastActivity(Date.now()-Number(params.get("age")));
 if(params.has("invalid")) localStorage.setItem("aruka_last_activity",params.get("invalid"));
 if(params.has("missing")) localStorage.removeItem("aruka_last_activity");
 sessionStorage.setItem("qa-seeded-run",params.get("run"));
}
window.qa = {
 run:params.get("run"), instance:crypto.randomUUID(), logouts:[], queries:0, layoutQueries:0, mutations:0, profileQueries:0, inputs:[], lifecycle:[], failure:params.has("fail"),
 setAge(ms){writeLastActivity(Date.now()-ms)},
 refresh(){supabase.auth.emit("TOKEN_REFRESHED",{user:{id:"synthetic"}})},
 signOutEvent(){supabase.auth.emit("SIGNED_OUT",null)},
 visible(id){const node=document.getElementById(id);return !!node && node.checkVisibility()},
};
for(const type of ["mousemove","mousedown","keydown","wheel","click","touchstart","touchmove","focus"]){
 window.addEventListener(type,event=>qa.inputs.push({type,visible:document.visibilityState,dx:event.movementX,dy:event.movementY,trusted:event.isTrusted}),true);
}
for(const type of ["visibilitychange","freeze","resume","pageshow","pagehide"]){
 window.addEventListener(type,()=>qa.lifecycle.push({type,visible:document.visibilityState,age:Date.now()-Number(localStorage.getItem("aruka_last_activity"))}),true);
}
function Protected(){
 useLayoutEffect(()=>{qa.layoutQueries++},[]);
 useEffect(()=>{qa.queries++},[]);
 const content=<><button id="protected" onClick={()=>qa.mutations++}>Protected data</button>{createPortal(<span id="portal">Cached sensitive content</span>,document.body)}</>;
 return params.has("pwa") ? <PwaExperienceManager role="professional">{content}</PwaExperienceManager> : content;
}
function RouteProbe(){
 const location=useLocation();
 useLayoutEffect(()=>{qa.route=location.pathname+location.search;qa.from=location.state?.from?.pathname+(location.state?.from?.search || "")},[location]);
 return null;
}
createRoot(document.getElementById("root")).render(<MemoryRouter initialEntries={[params.get("route") || "/dashboard?notificacoes=1"]}><RouteProbe/><Routes>
 <Route path="/dashboard" element={<ProtectedRoute><Protected/></ProtectedRoute>}/>
 <Route path="/login" element={<ResumeSession><div id="login">Login</div></ResumeSession>}/>
 <Route path="/" element={<ResumeSession><div id="public">Public</div></ResumeSession>}/>
 <Route path="/criar-senha" element={<InviteAccessRoute><Protected/></InviteAccessRoute>}/>
 <Route path="/redefinir-senha" element={<PasswordRecoveryRoute><Protected/></PasswordRecoveryRoute>}/>
</Routes></MemoryRouter>);
`;
const mock = `
let session = new URLSearchParams(location.search).has("noSession") ? null : {user:{id:"synthetic"}};
const listeners = new Set();
export function consumeInitialLinkActivity(){return new URLSearchParams(location.search).has("validatedLink")}
export const supabase = {auth:{
 getSession:async()=>({data:{session},error:null}),
 onAuthStateChange(fn){listeners.add(fn);queueMicrotask(()=>fn("INITIAL_SESSION",session));return {data:{subscription:{unsubscribe(){listeners.delete(fn)}}}}},
 emit(event,next){session=next;for(const fn of listeners)fn(event,session)},
 async signOut(){
   qa.logouts.push({visibility:document.visibilityState,protected:!!document.getElementById("protected"),portal:!!document.getElementById("portal")});
   await new Promise(resolve=>setTimeout(resolve,100));
   if(qa.failure)return {error:new Error("isolated network failure")};
   supabase.auth.emit("SIGNED_OUT",null);
   return {error:null};
 }
}};
`;
const plugin = {
 name:"background-idle-qa",enforce:"pre",
 resolveId(source) {
  if(source==="virtual:pwa-register/react")return "\0qa-register-sw";
  if (/\/services\/supabase(?:\.js)?$/.test(source)) return "\0qa-supabase";
  if (/\/services\/perfisService(?:\.js)?$/.test(source)) return "\0qa-profile";
  if (source==="/qa-background.jsx") return root+"/qa-background.jsx";
 },
 load(id){
  if(id==="\0qa-register-sw")return 'export function useRegisterSW(){return {needRefresh:[true],updateServiceWorker:async()=>{}}}';
  if(id==="\0qa-supabase") return mock;
  if(id==="\0qa-profile") return 'export async function buscarPerfilUsuario(){qa.profileQueries++;return {role:"profissional",tipoAcesso:"profissional"}}';
  if(id===root+"/qa-background.jsx")return harness;
 },
 configureServer(server){server.middlewares.use(async(req,res,next)=>{
  if(req.url.startsWith("/qa-background.html")){
   res.setHeader("Content-Type","text/html");
   res.end(await server.transformIndexHtml(req.url,'<!doctype html><html><body><div id="root"></div><script type="module" src="/qa-background.jsx"></script></body></html>'));return;
  }
  if(req.url==="/qa-other.html"){res.setHeader("Content-Type","text/html");res.end("<!doctype html><title>Other app</title>");return}
  next();
 })}
};
const server=await createServer({root,configFile:false,plugins:[plugin,react()],optimizeDeps:{noDiscovery:true,include:["react","react-dom","react-dom/client","react-router-dom","lucide-react"]},server:{host:"127.0.0.1",port,strictPort:true,hmr:false}});
const profile=mkdtempSync(join(tmpdir(),"aruka-qa-background-idle-"));
let chrome,cdp,other;
const results=[];
let run=0;
const read=(expr,client=cdp)=>evaluateCdp(client,expr);
async function wait(expr,client=cdp,timeout=20000){
 const start=Date.now();
 while(Date.now()-start<timeout){try{if(await read("Boolean("+expr+")",client))return}catch{}await sleep(100)}
 const state=await read("({route:window.qa?.route,logouts:window.qa?.logouts,visibility:document.visibilityState,html:document.body.innerText.slice(0,240),queries:window.qa?.queries,age:Date.now()-Number(localStorage.getItem('aruka_last_activity')),lifecycle:window.qa?.lifecycle,inputs:window.qa?.inputs})",client).catch(()=>null);
 throw Error("wait timeout "+expr+" "+JSON.stringify(state));
}
async function open(query="age=0"){
 const next=String(++run);
 await cdp.send("Page.bringToFront");await cdp.send("Page.navigate",{url:origin+"/qa-background.html?"+query+"&run="+next});
 await wait("window.qa?.run==="+JSON.stringify(next)+" && document.visibilityState==='visible' && !!qa.route");
}
async function hidden(){
 await other.send("Page.bringToFront"); await wait("document.visibilityState==='hidden'");
}
async function visible(){
 await cdp.send("Page.bringToFront"); await wait("document.visibilityState==='visible'");
}
async function assertLogout(){
 await wait("document.getElementById('login')");
 const logouts=await read("qa.logouts");
 assert.deepEqual(logouts,[{visibility:"visible",protected:false,portal:false}]);
 assert.equal(await read("qa.from"),"/dashboard?notificacoes=1");
 assert.equal(await read("qa.mutations"),0);
}
try{
 await server.listen();
 ({child:chrome}=await startChromeQa({cdpPort,profileDir:profile,headless:false,timeoutMs:30000}));
 cdp=createCdpClient(await getCdpWebSocketUrl(cdpPort));await cdp.ready;await cdp.send("Runtime.enable");await cdp.send("Page.enable");
 other=createCdpClient(await getCdpWebSocketUrl(cdpPort));await other.ready;await other.send("Page.enable");await other.send("Page.navigate",{url:origin+"/qa-other.html"});
 for(const minutes of [31,240,480]){
  await open();await wait("qa.visible('protected')");await hidden();
  await wait("!qa.visible('protected') && !qa.visible('portal')");
  await read("qa.setAge("+minutes+"*60000);qa.refresh()");
  const marker=await read("localStorage.getItem('aruka_last_activity')");
  await sleep(500);
  assert.equal(await read("qa.logouts.length"),0);
  assert.equal(await read("localStorage.getItem('aruka_last_activity')"),marker);
  await visible();await assertLogout();
  assert.equal(await read("qa.layoutQueries"),1);
  results.push("hidden refresh; "+minutes+" min; protected tree removed before global logout; context preserved");
 }
 await open();await wait("qa.visible('protected')");await hidden();await read("qa.setAge(10*60000);qa.refresh()");
 const fresh=await read("localStorage.getItem('aruka_last_activity')");
 await visible();await wait("qa.visible('protected')");
 assert.equal(await read("qa.logouts.length"),0);assert.equal(await read("localStorage.getItem('aruka_last_activity')"),fresh,JSON.stringify(await read("qa.inputs")));
 results.push("return before timeout; marker unchanged by focus or refresh");
 await open("age=1798500");await wait("document.querySelector('.session-timeout-modal')");await assertLogout();results.push("visible timer expiry");
 await open("age=1750000");await wait("document.querySelector('.session-timeout-modal')");
 await read("[...document.querySelectorAll('button')].find(b=>b.textContent==='Continuar sessão').click()");
 await wait("!document.querySelector('.session-timeout-modal') && qa.visible('protected')");
 assert.equal(await read("qa.logouts.length"),0);assert.ok(await read("Date.now()-Number(localStorage.getItem('aruka_last_activity'))<10000"));results.push("explicit warning continuation before deadline");
 await open("age=1750000");await wait("document.querySelector('.session-timeout-modal')");
 await read("[...document.querySelectorAll('button')].find(b=>b.textContent==='Sair agora').click()");
 await assertLogout();results.push("explicit global logout from warning");
 await open("age=1798000");await wait("document.querySelector('.session-timeout-modal')");await hidden();await sleep(2500);assert.equal(await read("qa.logouts.length"),0);await visible();await assertLogout();results.push("hidden timer expiry");
 for(const suffix of ["age=1860000","invalid=bad","invalid=Infinity","invalid=99999999999999","missing=1"]){
  await open(suffix);await assertLogout();assert.equal(await read("qa.queries+qa.layoutQueries"),0);results.push("initial protected route fails closed: "+suffix);
 }
 for(const route of ["/login","/"]){
  await open("age=1860000&route="+encodeURIComponent(route));
  await wait("qa.logouts.length===1 && qa.route==='/login'");
  assert.equal(await read("qa.profileQueries"),0);results.push("expired public resume has zero profile queries: "+route);
 }
 for(const route of ["/criar-senha","/redefinir-senha"]){
  await open("age=1860000&route="+encodeURIComponent(route));
  await wait("document.getElementById('login')");
  assert.equal(await read("qa.queries+qa.layoutQueries"),0);results.push("expired direct password route fails closed: "+route);
  await open("age=1860000&validatedLink=1&route="+encodeURIComponent(route));
  await wait("qa.visible('protected')");assert.equal(await read("qa.logouts.length"),0);results.push("verified link opens password form: "+route);
 }
 await open();await wait("qa.visible('protected')");
 const previousDocument=await read("qa.instance");
 await read("history.replaceState(null,'','/qa-background.html');qa.setAge(31*60000)");
 await cdp.send("Page.reload");await wait("qa.instance!=="+JSON.stringify(previousDocument)+" && qa.route==='/login' && Boolean(document.getElementById('login'))");
 assert.equal(await read("qa.queries+qa.layoutQueries"),0);results.push("persistent browser reload after expiry");
 await open();await wait("qa.visible('protected')");
 await read("history.replaceState(null,'','/qa-background.html')");
 const history=await cdp.send("Page.getNavigationHistory");const entry=history.entries[history.currentIndex].id;
 await cdp.send("Page.navigate",{url:origin+"/qa-other.html"});await wait("location.pathname==='/qa-other.html'");
 await read("localStorage.setItem('aruka_last_activity',String(Date.now()-31*60000))",other);
 await cdp.send("Page.navigateToHistoryEntry",{entryId:entry});await wait("window.qa?.route==='/login' && Boolean(document.getElementById('login'))");
 assert.equal(await read("qa.logouts.length"),1);assert.equal(await read("qa.mutations"),0);results.push("history restoration after expiry");
 await open();await wait("qa.visible('protected')");await hidden();await wait("!qa.visible('protected')");await read("qa.setAge(31*60000)");
 assert.ok(await read("Date.now()-Number(localStorage.getItem('aruka_last_activity'))>=31*60000"));
 await read("history.replaceState(null,'','/qa-background.html?run='+qa.run)");
 await cdp.send("Page.setWebLifecycleState",{state:"frozen"});await sleep(300);
 await cdp.send("Page.setWebLifecycleState",{state:"active"});await visible();await assertLogout();results.push("suspension and resume with expired marker");
 await open("age=1860000&fail=1");await wait("document.querySelector('.session-timeout-error')");
 assert.equal(await read("qa.logouts.length"),1);assert.equal(await read("qa.queries+qa.layoutQueries"),0);
 assert.equal(await read("[...document.querySelectorAll('button')].some(b=>b.textContent==='Continuar sessão')"),false);
 await read("localStorage.setItem('aruka_last_activity',String(Date.now()))",other);await sleep(150);
 assert.equal(await read("qa.queries+qa.layoutQueries"),0);assert.equal(await read("qa.logouts.length"),1);
 await read("qa.failure=false;[...document.querySelectorAll('button')].find(b=>b.textContent==='Tentar novamente').click()");
 await wait("document.getElementById('login')");assert.equal(await read("qa.logouts.length"),2);results.push("failed network logout remains locked, retry works");
 await open();await wait("qa.visible('protected')");await hidden();
 await read("localStorage.setItem('aruka_logged_out_at',String(Date.now()))",other);
 await wait("qa.logouts.length===1");assert.equal(await read("qa.logouts[0].visibility"),"hidden");results.push("explicit cross-tab logout while hidden");
 await open("noSession=1");await wait("document.getElementById('login')");assert.equal(await read("qa.queries+qa.layoutQueries"),0);assert.equal(await read("qa.logouts.length"),0);results.push("missing or invalid Auth session");
 await open();await wait("qa.visible('protected')");await read("qa.signOutEvent()");
 await wait("document.getElementById('login')");assert.equal(await read("qa.logouts.length"),0);results.push("Auth revocation event");
 await open("age=0&pwa=1");await wait("document.querySelector('.pwa-panel-primary')?.textContent==='Atualizar'");
 await read("window.confirm=()=>true;document.querySelector('.pwa-panel-primary').click()");
 await wait("document.querySelector('.pwa-panel-primary')?.disabled");await hidden();await wait("!qa.visible('protected')");
 await read("(()=>{const realNow=Date.now;Date.now=()=>realNow()+16000})()");await visible();
 await wait("document.querySelector('.pwa-panel-primary')?.textContent==='Tentar ativar novamente' && !document.querySelector('.pwa-panel-primary').disabled");
 assert.equal(await read("qa.logouts.length"),0);results.push("pending PWA update fallback survives hiding without forced reload");
 console.log(JSON.stringify({chrome:"headed",isolatedSupabaseMock:true,results},null,2));
}catch(error){
 console.error("Completed cases:",JSON.stringify(results));
 throw error;
}finally{
 if(other)other.close();if(cdp)cdp.close();if(chrome)stopOwnedProcessTree(chrome);
 await server.close();
 try { await removeQaProfileDir(profile); }
 catch(error){ if(process.platform!=="win32" || !["EPERM","EBUSY","EACCES"].includes(error.code))throw error; console.warn("Disposable QA profile temporarily locked by Windows."); }
}
