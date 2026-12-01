import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { loadQaEnvFile } from '../../scripts/lib/qa-environment-guard.mjs';
import { startViteQaServer, startChromeQa, getCdpWebSocketUrl, createCdpClient, evaluateCdp, sleep } from '../../scripts/lib/browser-qa-runtime.mjs';
import { stopOwnedProcessTree } from '../../scripts/lib/qa-process-cleanup.mjs';

loadQaEnvFile();
const url = new URL(process.env.VITE_SUPABASE_URL || '');
if (url.protocol !== 'http:' || !['localhost','127.0.0.1'].includes(url.hostname) || url.port !== '54321' || process.env.QA_USER_EMAIL !== 'qa.local@aruka.test' || !process.env.QA_USER_PASSWORD) throw Error('LOCAL_QA_GUARD_FAILED');
const anon = readFileSync('scripts/lib/local-supabase-runtime.mjs','utf8').match(/const DEFAULT_LOCAL_ANON_KEY\s*=\s*"([^"]+)"/)?.[1];
const api = createClient(url.origin, anon, { auth: { persistSession: false, autoRefreshToken: false } });
const auth = await api.auth.signInWithPassword({ email:process.env.QA_USER_EMAIL, password:process.env.QA_USER_PASSWORD });
if (auth.error || auth.data.user?.email !== 'qa.local@aruka.test') throw Error('QA_LOGIN_FAILED');
const user=auth.data.user.id, plan='a9f10000-0000-4000-8000-000000000001', student='a9f10000-0000-4000-8000-000000000002';
async function ensure(table, row) {
  const old=await api.from(table).select('*').eq('id',row.id).maybeSingle();
  if (old.error) throw Error(`${table}:READ_FAILED`);
  if (old.data) { if (old.data.user_id!==user || old.data.nome!==row.nome) throw Error(`${table}:FIXTURE_CONFLICT`); return; }
  const result=await api.from(table).insert(row); if (result.error) throw Error(`${table}:INSERT_FAILED:${result.error.code}`);
}
await ensure('planos',{id:plan,user_id:user,nome:'Hotfix QA Semestral',duracao_meses:6,valor:659.40,permite_parcelamento:true,quantidade_parcelas:6,valor_parcela:109.90,intervalo_parcelas_meses:1,ativo:true});
await ensure('alunos',{id:student,user_id:user,nome:'Hotfix QA Sintetico',whatsapp:'',inicio:'2026-01-01',vencimento:'2026-02-01',plano:plan,valor:659.40,status:'Ativo',acompanhamento_status:'ativo',observacoes:'fixture:post-release-hotfix'});
const before=await api.from('pagamentos').select('id').eq('aluno_id',student);
if (before.error || before.data.length > 6) throw Error('FIXTURE_STATE_REQUIRES_REVIEW');
const port=18518, cdpPort=19518, dir=join(process.env.TEMP||process.env.TMP,`aruka-hotfix-finance-${process.pid}`);
let server,chrome,client;
async function wait(expression) { for(let i=0;i<160;i++){ if(await evaluateCdp(client,expression)) return; await sleep(200); } throw Error('UI_TIMEOUT'); }
try {
  server=await startViteQaServer({port,env:{VITE_SUPABASE_URL:url.origin,VITE_SUPABASE_ANON_KEY:anon}});
  chrome=await startChromeQa({cdpPort,profileDir:dir}); client=createCdpClient(await getCdpWebSocketUrl(cdpPort)); await client.ready;
  await client.send('Page.enable'); await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await client.send('Page.navigate',{url:`${server.baseUrl}/login`}); await wait(`!!document.querySelector('input[type="password"]')`);
  await evaluateCdp(client,`(() => { const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for(const [s,v] of [['input[type="email"]',${JSON.stringify(process.env.QA_USER_EMAIL)}],['input[type="password"]',${JSON.stringify(process.env.QA_USER_PASSWORD)}]]){const e=document.querySelector(s);set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));} document.querySelector('button[type="submit"]').click(); return true;})()`);
  await wait(`!location.pathname.includes('/login')`);
  await client.send('Page.navigate',{url:`${server.baseUrl}/financeiro?alunoId=${student}`});
  if (before.data.length === 0) {
  await wait(`!![...document.querySelectorAll('button')].find(x=>x.innerText.startsWith('Encerrados ('))`);
  await evaluateCdp(client,`[...document.querySelectorAll('button')].find(x=>x.innerText.startsWith('Encerrados (')).click()`);
  await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes('Hotfix QA Sintetico'))`);
  await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes('Hotfix QA Sintetico')).querySelector('.table-actions-trigger').click()`);
  await wait(`!![...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Renovar plano'))`);
  await evaluateCdp(client,`[...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Renovar plano')).click()`);
  await wait(`!!document.querySelector('.renovacao-plano-modal select')`);
  const initial=await evaluateCdp(client,`(() => { const m=document.querySelector('.renovacao-plano-modal'); return {text:m.innerText, modes:[...m.querySelectorAll('select')].map(x=>x.value)}; })()`);
  if (!initial.modes.includes('nenhum')) throw Error('RENEWAL_DEFAULT_NOT_NONE');
  await evaluateCdp(client,`(() => {const s=[...document.querySelectorAll('.renovacao-plano-modal select')].find(x=>[...x.options].some(o=>o.value==='primeira')); if(!s) throw Error('FIRST_MODE_MISSING'); s.value='primeira'; s.dispatchEvent(new Event('change',{bubbles:true})); return true;})()`);
  await wait(`document.querySelector('.renovacao-plano-modal')?.innerText.includes('109,90')`);
  await evaluateCdp(client,`[...document.querySelectorAll('.renovacao-plano-modal button')].find(x=>x.innerText.includes('Confirmar renovacao')).click()`);
  await wait(`!document.querySelector('.renovacao-plano-modal')`);
  const payments=await api.from('pagamentos').select('valor,parcela,total_parcelas,tipo_movimento').eq('aluno_id',student);
  const contracts=await api.from('aluno_contratos').select('valor,status').eq('aluno_id',student).eq('status','ativo');
  if(payments.error||contracts.error||payments.data.length!==1||Number(payments.data[0].valor)!==109.90||payments.data[0].parcela!=='1'||payments.data[0].total_parcelas!==6||contracts.data.length!==1||Number(contracts.data[0].valor)!==659.40) throw Error('UI_RENEWAL_PERSISTENCE_MISMATCH');
  console.log('UI_FIRST_INSTALLMENT_PASS contract=659.40 payment=109.90 balance=549.50 installment=1/6');
  }
  await client.send('Page.navigate',{url:`${server.baseUrl}/financeiro?alunoId=${student}`});
  await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes('Hotfix QA Sintetico'))`);
  for (let installment=Math.max(before.data.length+1,2);installment<=6;installment++) {
    const state=await api.from('pagamentos').select('valor,parcela,total_parcelas').eq('aluno_id',student);
    if(state.error || state.data.length!==installment-1 || state.data.some(x=>Number(x.valor)!==109.90||x.total_parcelas!==6)) throw Error('FIXTURE_PAYMENT_STATE_MISMATCH');
    await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes('Hotfix QA Sintetico'))?.querySelector('.table-button-success')`);
    await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes('Hotfix QA Sintetico')).querySelector('.table-button-success').click()`);
    await wait(`!!document.querySelector('.pagamento-modal')`);
    const modal=await evaluateCdp(client,`document.querySelector('.pagamento-modal').innerText`);
    if(!modal.includes(`parcela ${installment}/6`)) throw Error('UI_INSTALLMENT_NUMBER_MISMATCH');
    await evaluateCdp(client,`[...document.querySelectorAll('.pagamento-modal button')].find(x=>x.innerText.includes('Salvar pagamento')).click()`);
    await wait(`!document.querySelector('.pagamento-modal')`);
    const after=await api.from('pagamentos').select('valor,parcela').eq('aluno_id',student);
    if(after.error||after.data.length!==installment||Math.round(after.data.reduce((sum,x)=>sum+Number(x.valor),0)*100)!==10990*installment) throw Error('UI_PAYMENT_PERSISTENCE_MISMATCH');
    console.log(`UI_INSTALLMENT_${installment}_PASS received_cents=${10990*installment} balance_cents=${65940-10990*installment}`);
    await sleep(400);
  }
  await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes('Hotfix QA Sintetico'))`);
  const end=await evaluateCdp(client,`(() => {const r=[...document.querySelectorAll('tr')].find(x=>x.innerText.includes('Hotfix QA Sintetico'));return {text:r.innerText,receive:!!r.querySelector('.table-button-success')};})()`);
  if(end.receive || !end.text.includes('Quitado')) throw Error('UI_FINAL_STATUS_MISMATCH');
  console.log('UI_SIX_INSTALLMENTS_COMPLETE no_seventh_charge=true');
} finally {
  client?.close(); if(chrome?.child) stopOwnedProcessTree(chrome.child); if(server?.child) stopOwnedProcessTree(server.child);
  await api.auth.signOut();
}
process.exit(0);
