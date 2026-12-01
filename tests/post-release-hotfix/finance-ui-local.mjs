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
const rounding = process.argv.includes('--rounding');
const residualV2 = process.argv.includes('--residual-v2');
const residual = process.argv.includes('--residual') || residualV2;
const config = residual
  ? { plan:residualV2?'a9f10000-0000-4000-8000-000000000007':'a9f10000-0000-4000-8000-000000000005',student:residualV2?'a9f10000-0000-4000-8000-000000000008':'a9f10000-0000-4000-8000-000000000006',planName:residualV2?'Hotfix QA Residual V2':'Hotfix QA Residual',studentName:residualV2?'Hotfix QA Residual V2 Sintetico':'Hotfix QA Residual Sintetico',total:100,first:33.33,count:3,amounts:[3333,3333,3333] }
  : rounding
  ? { plan:'a9f10000-0000-4000-8000-000000000003',student:'a9f10000-0000-4000-8000-000000000004',planName:'Hotfix QA Centavos',studentName:'Hotfix QA Centavos Sintetico',total:100,first:33.33,count:3,amounts:[3333,3333,3334] }
  : { plan:'a9f10000-0000-4000-8000-000000000001',student:'a9f10000-0000-4000-8000-000000000002',planName:'Hotfix QA Semestral',studentName:'Hotfix QA Sintetico',total:659.40,first:109.90,count:6,amounts:[10990,10990,10990,10990,10990,10990] };
const user=auth.data.user.id, {plan, student}=config;
async function ensure(table, row) {
  const old=await api.from(table).select('*').eq('id',row.id).maybeSingle();
  if (old.error) throw Error(`${table}:READ_FAILED`);
  if (old.data) { if (old.data.user_id!==user || old.data.nome!==row.nome) throw Error(`${table}:FIXTURE_CONFLICT`); return; }
  const result=await api.from(table).insert(row); if (result.error) throw Error(`${table}:INSERT_FAILED:${result.error.code}`);
}
await ensure('planos',{id:plan,user_id:user,nome:config.planName,duracao_meses:config.count,valor:config.total,permite_parcelamento:true,quantidade_parcelas:config.count,valor_parcela:config.first,intervalo_parcelas_meses:1,ativo:true});
await ensure('alunos',{id:student,user_id:user,nome:config.studentName,whatsapp:'',inicio:residual?'2026-11-01':'2026-01-01',vencimento:residual?'2027-02-01':'2026-02-01',plano:plan,valor:config.total,status:'Ativo',acompanhamento_status:'ativo',observacoes:'fixture:post-release-hotfix'});
let before=await api.from('pagamentos').select('id,valor,parcela,total_parcelas').eq('aluno_id',student);
if (before.error || before.data.length > config.count+(residual?1:0)) throw Error('FIXTURE_STATE_REQUIRES_REVIEW');
if(residual && before.data.length===0) {
  const rows=[1,2,3].map(n=>({id:`a9f10000-0000-4000-8000-0000000000${residualV2?'2':'1'}${n}`,user_id:user,aluno_id:student,plano:config.planName,valor:33.33,data_pagamento:'2026-11-01',forma_pagamento:'Pix',parcela:String(n),total_parcelas:3,tipo_movimento:'pagamento_parcela',vencimento_novo:'2027-02-01'}));
  const result=await api.from('pagamentos').insert(rows); if(result.error) throw Error(`RESIDUAL_FIXTURE_INSERT_FAILED:${result.error.code}`);
  before=await api.from('pagamentos').select('id,valor,parcela,total_parcelas').eq('aluno_id',student);
}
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
  if(residual) {
    if (before.data.length === 3) {
    if(before.error || before.data.length!==3 || Math.round(before.data.reduce((s,p)=>s+Number(p.valor),0)*100)!==9999 || new Set(before.data.map(p=>p.parcela)).size!==3) throw Error('RESIDUAL_FIXTURE_REQUIRES_REVIEW');
    await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}))`);
    const row=await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)})).innerText`);
    if(row.includes('Quitado') || !row.includes('3/3')) throw Error('RESIDUAL_PREMATURE_SETTLEMENT');
    await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)})).querySelector('.table-button-success').click()`);
    await wait(`!!document.querySelector('.pagamento-modal')`);
    const modal=await evaluateCdp(client,`(() => {const m=document.querySelector('.pagamento-modal');return {text:m.innerText,value:Number([...m.querySelectorAll('label')].find(x=>x.innerText.includes('Valor recebido'))?.querySelector('input')?.value)};})()`);
    if(!modal.text.includes('parcela 3/3') || !modal.text.includes('Saldo pendente:') || !modal.text.includes('0,01') || Math.round(modal.value*100)!==1) throw Error('RESIDUAL_SUGGESTION_MISMATCH');
    await evaluateCdp(client,`[...document.querySelectorAll('.pagamento-modal button')].find(x=>x.innerText.includes('Salvar pagamento')).click()`);
    await wait(`!document.querySelector('.pagamento-modal')`);
    const after=await api.from('pagamentos').select('valor,parcela').eq('aluno_id',student);
    if(after.error || after.data.length!==4 || Math.round(after.data.reduce((s,p)=>s+Number(p.valor),0)*100)!==10000 || !after.data.some(p=>Number(p.valor)===0.01&&p.parcela==='3')) throw Error('RESIDUAL_PERSISTENCE_MISMATCH');
    await wait(`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}))?.innerText.includes('Quitado')`);
    const final=await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)})).innerText`);
    if(!final.includes('Quitado')) throw Error('RESIDUAL_FINAL_STATUS_MISMATCH');
    console.log('UI_RESIDUAL_PASS pre_received=99.99 suggested=0.01 post_received=100.00 last_installment=3/3');
    } else if(before.data.length!==4 || Math.round(before.data.reduce((s,p)=>s+Number(p.valor),0)*100)!==10000) throw Error('RESIDUAL_FIXTURE_REQUIRES_REVIEW');
    await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}))`);
    const finalRow=await evaluateCdp(client,`(() => {const r=[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}));return {text:r.innerText,receive:!!r.querySelector('.table-button-success')};})()`);
    if(finalRow.receive || !finalRow.text.includes('Quitado')) throw Error('RESIDUAL_EXTRA_CHARGE');
    await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)})).querySelector('.table-actions-trigger').click()`);
    await wait(`!![...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Ver histórico'))`);
    await evaluateCdp(client,`[...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Ver histórico')).click()`);
    await wait(`!!document.querySelector('.historico-financeiro-modal .financeiro-history-data-table tbody')`);
    const history=await evaluateCdp(client,`[...document.querySelectorAll('.historico-financeiro-modal .financeiro-history-data-table tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))`);
    if(history.length!==4 || !history.some(r=>r[4]==='3' && r[1].includes('0,01'))) throw Error('RESIDUAL_HISTORY_MISMATCH');
    console.log('UI_RESIDUAL_HISTORY_PASS rows=4 adjustment_installment=3 no_extra_charge=true');
  } else {
  if (before.data.length === 0) {
  await wait(`!![...document.querySelectorAll('button')].find(x=>x.innerText.startsWith('Encerrados ('))`);
  await evaluateCdp(client,`[...document.querySelectorAll('button')].find(x=>x.innerText.startsWith('Encerrados (')).click()`);
  await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}))`);
  await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)})).querySelector('.table-actions-trigger').click()`);
  await wait(`!![...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Renovar plano'))`);
  await evaluateCdp(client,`[...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Renovar plano')).click()`);
  await wait(`!!document.querySelector('.renovacao-plano-modal select')`);
  const initial=await evaluateCdp(client,`(() => { const m=document.querySelector('.renovacao-plano-modal'); return {text:m.innerText, modes:[...m.querySelectorAll('select')].map(x=>x.value)}; })()`);
  if (!initial.modes.includes('nenhum')) throw Error('RENEWAL_DEFAULT_NOT_NONE');
  await evaluateCdp(client,`(() => {const s=[...document.querySelectorAll('.renovacao-plano-modal select')].find(x=>[...x.options].some(o=>o.value==='primeira')); if(!s) throw Error('FIRST_MODE_MISSING'); s.value='primeira'; s.dispatchEvent(new Event('change',{bubbles:true})); return true;})()`);
  await wait(`document.querySelector('.renovacao-plano-modal')?.innerText.includes(${JSON.stringify(config.first.toFixed(2).replace('.',','))})`);
  await evaluateCdp(client,`[...document.querySelectorAll('.renovacao-plano-modal button')].find(x=>x.innerText.includes('Confirmar renovacao')).click()`);
  await wait(`!document.querySelector('.renovacao-plano-modal')`);
  const payments=await api.from('pagamentos').select('valor,parcela,total_parcelas,tipo_movimento').eq('aluno_id',student);
  const contracts=await api.from('aluno_contratos').select('valor,status').eq('aluno_id',student).eq('status','ativo');
  if(payments.error||contracts.error||payments.data.length!==1||Number(payments.data[0].valor)!==config.first||payments.data[0].parcela!=='1'||payments.data[0].total_parcelas!==config.count||contracts.data.length!==1||Number(contracts.data[0].valor)!==config.total) throw Error('UI_RENEWAL_PERSISTENCE_MISMATCH');
  console.log(`UI_FIRST_INSTALLMENT_PASS contract=${config.total} payment=${config.first} installment=1/${config.count}`);
  }
  await client.send('Page.navigate',{url:`${server.baseUrl}/financeiro?alunoId=${student}`});
  await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}))`);
  for (let installment=Math.max(before.data.length+1,2);installment<=config.count;installment++) {
    const state=await api.from('pagamentos').select('valor,parcela,total_parcelas').eq('aluno_id',student);
    if(state.error || state.data.length!==installment-1 || state.data.some(x=>Math.round(Number(x.valor)*100)!==config.amounts[Number(x.parcela)-1]||x.total_parcelas!==config.count)) throw Error('FIXTURE_PAYMENT_STATE_MISMATCH');
    await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}))?.querySelector('.table-button-success')`);
    await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)})).querySelector('.table-button-success').click()`);
    await wait(`!!document.querySelector('.pagamento-modal')`);
    const modal=await evaluateCdp(client,`document.querySelector('.pagamento-modal').innerText`);
    if(!modal.includes(`parcela ${installment}/${config.count}`)) throw Error('UI_INSTALLMENT_NUMBER_MISMATCH');
    const suggested=await evaluateCdp(client,`Number([...document.querySelectorAll('.pagamento-modal label')].find(x=>x.innerText.includes('Valor recebido'))?.querySelector('input')?.value)`);
    if(Math.round(suggested*100)!==config.amounts[installment-1]) throw Error(`UI_SUGGESTED_VALUE_MISMATCH_${installment}`);
    await evaluateCdp(client,`[...document.querySelectorAll('.pagamento-modal button')].find(x=>x.innerText.includes('Salvar pagamento')).click()`);
    await wait(`!document.querySelector('.pagamento-modal')`);
    const after=await api.from('pagamentos').select('valor,parcela').eq('aluno_id',student);
    const expected=config.amounts.slice(0,installment).reduce((a,b)=>a+b,0);
    if(after.error||after.data.length!==installment||Math.round(after.data.reduce((sum,x)=>sum+Number(x.valor),0)*100)!==expected) throw Error('UI_PAYMENT_PERSISTENCE_MISMATCH');
    console.log(`UI_INSTALLMENT_${installment}_PASS received_cents=${expected} balance_cents=${Math.round(config.total*100)-expected}`);
    await sleep(400);
  }
  await wait(`!![...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}))`);
  const end=await evaluateCdp(client,`(() => {const r=[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)}));return {text:r.innerText,receive:!!r.querySelector('.table-button-success')};})()`);
  if(end.receive || !end.text.includes('Quitado')) throw Error('UI_FINAL_STATUS_MISMATCH');
  console.log(`UI_INSTALLMENTS_COMPLETE count=${config.count} no_extra_charge=true`);
  await evaluateCdp(client,`[...document.querySelectorAll('tr')].find(x=>x.innerText.includes(${JSON.stringify(config.studentName)})).querySelector('.table-actions-trigger').click()`);
  await wait(`!![...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Ver histórico'))`);
  await evaluateCdp(client,`[...document.querySelectorAll('[role="menuitem"]')].find(x=>x.innerText.includes('Ver histórico')).click()`);
  await wait(`!!document.querySelector('.historico-financeiro-modal .financeiro-history-data-table tbody')`);
  const history=await evaluateCdp(client,`[...document.querySelectorAll('.historico-financeiro-modal .financeiro-history-data-table tbody tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()))`);
  const persisted=await api.from('pagamentos').select('valor,parcela,data_pagamento,vencimento_parcela').eq('aluno_id',student);
  if(persisted.error || history.length!==config.count || persisted.data.length!==config.count) throw Error('UI_HISTORY_COUNT_MISMATCH');
  const displayed=history.map(row=>Number(row[4])).sort((a,b)=>a-b);
  if(displayed.some((value,i)=>value!==i+1)) throw Error('UI_HISTORY_INSTALLMENT_MISMATCH');
  for(const p of persisted.data) {
    const format=date=>date ? date.split('-').reverse().join('/') : '-';
    const match=history.find(row=>row[4]===String(p.parcela));
    if(!match || match[0]!==format(p.data_pagamento) || match[5]!==format(p.vencimento_parcela) || !match[1].includes(Number(p.valor).toFixed(2).replace('.',','))) throw Error('UI_HISTORY_CONTENT_MISMATCH');
  }
  console.log(`UI_HISTORY_PASS count=${config.count} dates=match due_dates=match amounts=match`);
  }
} finally {
  client?.close(); if(chrome?.child) stopOwnedProcessTree(chrome.child); if(server?.child) stopOwnedProcessTree(server.child);
  await api.auth.signOut();
}
process.exit(0);
