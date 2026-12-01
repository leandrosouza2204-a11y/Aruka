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
const historicalConsumer = process.argv.includes('--historical-consumer');
const legacyAssets = process.argv.includes('--legacy-assets');
const scenarios = process.argv.includes('--scenarios') || historicalConsumer || legacyAssets;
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
let before;
if (!scenarios) {
await ensure('planos',{id:plan,user_id:user,nome:config.planName,duracao_meses:config.count,valor:config.total,permite_parcelamento:true,quantidade_parcelas:config.count,valor_parcela:config.first,intervalo_parcelas_meses:1,ativo:true});
await ensure('alunos',{id:student,user_id:user,nome:config.studentName,whatsapp:'',inicio:residual?'2026-11-01':'2026-01-01',vencimento:residual?'2027-02-01':'2026-02-01',plano:plan,valor:config.total,status:'Ativo',acompanhamento_status:'ativo',observacoes:'fixture:post-release-hotfix'});
before=await api.from('pagamentos').select('id,valor,parcela,total_parcelas').eq('aluno_id',student);
if (before.error || before.data.length > config.count+(residual?1:0)) throw Error('FIXTURE_STATE_REQUIRES_REVIEW');
if(residual && before.data.length===0) {
  const rows=[1,2,3].map(n=>({id:`a9f10000-0000-4000-8000-0000000000${residualV2?'2':'1'}${n}`,user_id:user,aluno_id:student,plano:config.planName,valor:33.33,data_pagamento:'2026-11-01',forma_pagamento:'Pix',parcela:String(n),total_parcelas:3,tipo_movimento:'pagamento_parcela',vencimento_novo:'2027-02-01'}));
  const result=await api.from('pagamentos').insert(rows); if(result.error) throw Error(`RESIDUAL_FIXTURE_INSERT_FAILED:${result.error.code}`);
  before=await api.from('pagamentos').select('id,valor,parcela,total_parcelas').eq('aluno_id',student);
}
}
const port=legacyAssets?18519:18518, cdpPort=legacyAssets?19519:19518;
const dir=join(process.env.TEMP||process.env.TMP,`aruka-hotfix-finance-${process.pid}`);
let server,chrome,client,previewServer;
async function wait(expression) {
  for (let i = 0; i < 160; i++) {
    if (await evaluateCdp(client, expression)) return;
    await sleep(200);
  }
  const state = await evaluateCdp(client, '({path: location.pathname, title: document.querySelector("h1")?.textContent})');
  throw Error(`UI_TIMEOUT ${JSON.stringify(state)}`);
}
try {
  if (legacyAssets) {
    const { preview } = await import('vite');
    previewServer = await preview({
      configFile: false,
      root: join(process.cwd(), '.dashboard-qa', 'hotfix-legacy-bundle'),
      preview: { host: '127.0.0.1', port, strictPort: true },
    });
    server = { baseUrl: `http://127.0.0.1:${port}` };
  } else {
    server=await startViteQaServer({port,env:{VITE_SUPABASE_URL:url.origin,VITE_SUPABASE_ANON_KEY:anon}});
  }
  chrome=await startChromeQa({cdpPort,profileDir:dir}); client=createCdpClient(await getCdpWebSocketUrl(cdpPort)); await client.ready;
  await client.send('Page.enable'); await client.send('Runtime.enable');
  await client.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await client.send('Page.navigate',{url:`${server.baseUrl}/login`}); await wait(`!!document.querySelector('input[type="password"]')`);
  await evaluateCdp(client,`(() => { const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for(const [s,v] of [['input[type="email"]',${JSON.stringify(process.env.QA_USER_EMAIL)}],['input[type="password"]',${JSON.stringify(process.env.QA_USER_PASSWORD)}]]){const e=document.querySelector(s);set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));} document.querySelector('button[type="submit"]').click(); return true;})()`);
  await wait(`!location.pathname.includes('/login')`);
  if (scenarios) {
    await runFinancialScenarios(server.baseUrl);
  } else {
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
  }
} finally {
  client?.close(); if(chrome?.child) stopOwnedProcessTree(chrome.child); if(server?.child) stopOwnedProcessTree(server.child);
  previewServer?.httpServer.closeAllConnections();
  previewServer?.httpServer.close();
  await api.auth.signOut({ scope: 'local' });
}
process.exit(0);

async function runFinancialScenarios(baseUrl) {
  const installmentPlan = 'a9f10000-0000-4000-8000-000000000031';
  const cashPlan = 'a9f10000-0000-4000-8000-000000000032';
  for (const [id, nome, total, count, first] of [
    [installmentPlan, 'Hotfix QA Intermediario', 120, 3, 40],
    [cashPlan, 'Hotfix QA A Vista', 150, 1, 150],
  ]) {
    await ensure('planos', { id, user_id: user, nome, valor: total, duracao_meses: count,
      permite_parcelamento: count > 1, quantidade_parcelas: count, valor_parcela: first,
      intervalo_parcelas_meses: 1, ativo: true });
  }

  const attempt = Date.now().toString().slice(-8);
  const startDate = await evaluateCdp(client, 'new Intl.DateTimeFormat("sv-SE").format(new Date())');
  const [year, month, day] = startDate.split('-').map(Number);
  const nextDue = new Date(Date.UTC(year, month, Math.min(day, new Date(Date.UTC(year, month + 1, 0)).getUTCDate())))
    .toISOString().slice(0, 10).split('-').reverse().join('/');
  const testId = name => `[data-testid="${name}"]`;
  const select = selector => `document.querySelector(${JSON.stringify(selector)})`;
  async function click(selector) {
    await wait(`${select(selector)} && !${select(selector)}.disabled`);
    await evaluateCdp(client, `${select(selector)}.click()`);
  }
  async function setField(selector, value) {
    await wait(`(() => {
      const field = ${select(selector)};
      if (!field) return false;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, ${JSON.stringify(value)});
      field.dispatchEvent(new Event(field.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
      return true;
    })()`);
  }
  async function paymentsFor(id) {
    const result = await api.from('pagamentos').select('valor,parcela,total_parcelas,vencimento_parcela').eq('aluno_id', id).eq('user_id', user);
    if (result.error) throw Error('PAYMENT_READ_FAILED');
    return result.data;
  }
  async function renewalsFor(id) {
    const result = await api.from('acompanhamento_eventos').select('event_key').eq('aluno_id', id).eq('user_id', user).eq('tipo', 'plano_renovado');
    if (result.error) throw Error('RENEWAL_EVENTS_READ_FAILED');
    return result.data;
  }
  async function enroll(label, phone, selectedPlan, total) {
    const name = `Hotfix QA ${label} ${attempt}`;
    await client.send('Page.navigate', { url: `${baseUrl}/alunos` });
    await click(testId('aluno-new-button'));
    await setField(testId('aluno-name'), name);
    await setField(testId('aluno-phone'), phone);
    await setField(testId('aluno-plan-start'), startDate);
    await wait(`!!${select(testId('aluno-plan'))}?.querySelector('option[value="${selectedPlan}"]')`);
    await setField(testId('aluno-plan'), selectedPlan);
    await click(testId('aluno-form-submit'));
    await wait(`!${select(testId('aluno-form-modal'))}`);
    const saved = await api.from('alunos').select('id,valor,plano,inicio,vencimento').eq('nome', name).eq('user_id', user).single();
    if (saved.error || +saved.data.valor !== total || saved.data.plano !== selectedPlan || saved.data.inicio !== startDate || (await paymentsFor(saved.data.id)).length) {
      throw Error('INITIAL_CONTRACT_PERSISTENCE_MISMATCH');
    }
    return { id: saved.data.id, name, due: saved.data.vencimento };
  }
  const row = person => `[...document.querySelectorAll('.financeiro-desktop-table tbody tr')].find(r => r.cells[0]?.textContent.trim() === ${JSON.stringify(person.name)})`;
  async function finance(person) {
    await client.send('Page.navigate', { url: `${baseUrl}/financeiro?alunoId=${person.id}` });
    await wait(`!!(${row(person)})`);
  }
  async function menu(person, label) {
    await evaluateCdp(client, `(${row(person)}).querySelector('.table-actions-trigger').click()`);
    const item = `[...document.querySelectorAll('[role="menuitem"]')].find(b => b.textContent.trim() === ${JSON.stringify(label)})`;
    await wait(`!!(${item})`);
    await evaluateCdp(client, `(${item}).click()`);
  }
  async function openReceipt(person, number, count, cents, remaining) {
    await wait(`!!(${row(person)})?.querySelector('.table-button-success')`);
    await evaluateCdp(client, `(${row(person)}).querySelector('.table-button-success').click()`);
    await wait(`!!${select('.pagamento-modal input[type="number"]')}`);
    const modal = await evaluateCdp(client, `({
      text: ${select('.pagamento-modal')}.innerText,
      value: Number(${select('.pagamento-modal input[type="number"]')}.value)
    })`);
    if (!modal.text.includes(`parcela ${number}/${count}`) || !modal.text.includes(remaining) || Math.round(modal.value * 100) !== cents) throw Error('RECEIPT_SUGGESTION_MISMATCH');
  }
  async function receive(person, number, count, cents, remaining) {
    await openReceipt(person, number, count, cents, remaining);
    await click('.pagamento-modal-footer .table-button-success, .pagamento-modal-footer button:last-child');
    await wait(`!${select('.pagamento-modal')}`);
    await wait(`!!(${row(person)})`);
    const payments = await paymentsFor(person.id);
    if (payments.length !== 1 || +payments[0].valor * 100 !== cents || payments[0].parcela !== String(number) || payments[0].total_parcelas !== count) {
      throw Error('INITIAL_RECEIPT_PERSISTENCE_MISMATCH');
    }
  }
  async function closeModal(selector) {
    const button = `[...${select(selector)}.querySelectorAll('button')].find(b => b.textContent.trim() === 'Fechar')`;
    await evaluateCdp(client, `(${button}).click()`);
    await wait(`!${select(selector)}`);
  }
  const money = value => Number(value.replace(/[^\d,-]/g, '').replace(',', '.'));
  async function ledgerTotals() {
    if (await evaluateCdp(client, 'location.pathname') !== '/dashboard') {
      await client.send('Page.navigate', { url: `${baseUrl}/dashboard` });
    }
    await wait(`!!${select('.analytics-filters select')}`);
    await setField('.analytics-filters select', 'custom');
    await wait(`!!${select('.analytics-filters input[type="date"]')}`);
    const dayFor = offset => new Date(Date.UTC(year, month-1, day+offset)).toISOString().slice(0, 10);
    await setField('.analytics-filters label:nth-of-type(2) input', dayFor(-1));
    await setField('.analytics-filters label:nth-of-type(3) input', dayFor(1));
    await wait(`${select('.analytics-finance-total strong')}?.textContent.includes('R$')`);
    const dashboard = await evaluateCdp(client, `({
      chart: ${select('.analytics-finance-total strong')}.textContent,
      received: [...document.querySelectorAll('.analytics-kpi')].find(k => k.textContent.startsWith('RECEITA RECEBIDA')).querySelector('strong').textContent,
      pending: [...document.querySelectorAll('.analytics-kpi')].find(k => k.textContent.startsWith('A RECEBER')).querySelector('strong').textContent
    })`);
    if (!/R\$/.test(dashboard.pending) || money(dashboard.chart) !== money(dashboard.received)) throw Error('DASHBOARD_RECEIPT_MISMATCH');
    await client.send('Page.navigate', { url: `${baseUrl}/financeiro` });
    await wait(`!!${select('.financeiro-desktop-table tbody .table-actions-trigger')}`);
    const financeCards = await evaluateCdp(client, `[...document.querySelectorAll('h3')].filter(h => ['Receita Prevista','Receita Recebida','Receita Pendente'].includes(h.textContent)).map(h => h.nextElementSibling.textContent)`);
    if (financeCards.length !== 3) throw Error('FINANCE_SUMMARY_MISSING');
    return [dashboard.received, dashboard.pending, ...financeCards].map(money);
  }

  if (legacyAssets) {
    const person = await enroll('PWA Legado', '1165555' + attempt.slice(-4), installmentPlan, 120);
    await finance(person);
    await wait('(async () => !!(await navigator.serviceWorker.getRegistration())?.active)()');
    await client.send('Page.reload');
    await wait(`!!navigator.serviceWorker.controller && !!(${row(person)})`);
    await menu(person, 'Renovar plano');
    const legacyMode = '.renovacao-plano-modal select:has(option[value="sim"])';
    const confirm = '.renovacao-modal-footer button:last-child';
    await wait(`${select(legacyMode)}?.value === 'sim'`);
    await click(confirm);
    await wait(`document.body.innerText.includes('Não foi possível renovar o plano') && !${select(confirm)}?.disabled`);
    if ((await paymentsFor(person.id)).length || (await renewalsFor(person.id)).length) throw Error('OLD_PWA_UNSAFE_WRITE');
    await setField(legacyMode, 'nao');
    await click(confirm);
    await wait(`!${select('.renovacao-plano-modal')}`);
    if ((await paymentsFor(person.id)).length || (await renewalsFor(person.id)).length !== 1) throw Error('OLD_PWA_LEGITIMATE_RENEWAL_FAILED');
    console.log('UI_OLD_PWA_ASSETS_PASS service_worker=controlled reload=session_preserved payment=blocked message=visible unpaid=one_renewal');
    return;
  }

  if (historicalConsumer) {
    const person = await enroll('Historico Corrigido', '1175555' + attempt.slice(-4), installmentPlan, 120);
    const paymentId = crypto.randomUUID();
    const seeded = await api.from('pagamentos').insert({
      id: paymentId, user_id: user, aluno_id: person.id, plano: 'Hotfix QA Intermediario',
      valor: 120, data_pagamento: startDate, forma_pagamento: 'Pix', parcela: '1',
      total_parcelas: 1, tipo_movimento: 'renovacao_plano', vencimento_novo: person.due,
    });
    if (seeded.error) throw Error('HISTORICAL_CONSUMER_FIXTURE_FAILED');
    await finance(person);
    if (!(await evaluateCdp(client, `(${row(person)}).innerText`)).includes('Quitado')) throw Error('HISTORICAL_PRE_REPAIR_MISMATCH');
    const beforeCorrection = await ledgerTotals();
    // Reproduce the two persisted field changes on this synthetic payment only.
    // The repair transaction and its privileges are qualified separately.
    const corrected = await api.from('pagamentos').update({ valor: 40, total_parcelas: 3 })
      .eq('id', paymentId).eq('user_id', user).eq('aluno_id', person.id).select('id').single();
    if (corrected.error) throw Error('HISTORICAL_CONSUMER_CORRECTION_FAILED');
    await finance(person);
    const after = await evaluateCdp(client, `(${row(person)}).innerText`);
    if (!after.includes('Próxima 2/3') || !after.includes(nextDue) || after.includes('Quitado')) throw Error('HISTORICAL_POST_REPAIR_MISMATCH');
    await menu(person, 'Relatório do aluno');
    await wait(`!!${select('.relatorio-aluno-modal .financeiro-student-report-grid')}`);
    if (!(await evaluateCdp(client, `${select('.relatorio-aluno-modal .financeiro-student-report-grid')}.innerText`)).includes('40,00')) throw Error('HISTORICAL_REPORT_MISMATCH');
    await closeModal('.relatorio-aluno-modal');
    const afterCorrection = await ledgerTotals();
    const delta = afterCorrection.map((amount, i) => Math.round((amount - beforeCorrection[i]) * 100));
    if (delta.join(',') !== '-8000,8000,0,-8000,8000') throw Error(`HISTORICAL_CONSUMER_DELTA_MISMATCH:${delta.join(',')}`);
    console.log('UI_HISTORICAL_CONSUMERS_PASS receipts=-80.00 receivables=+80.00 contract_delta=0');
    return;
  }

  const beforeLedger = await ledgerTotals();

  const installment = await enroll('Inicial Parcelado', '1195555' + attempt.slice(-4), installmentPlan, 120);
  await finance(installment);
  await receive(installment, 1, 3, 4000, 'Saldo pendente: R$');
  const intermediate = await evaluateCdp(client, `(${row(installment)}).innerText`);
  if (!intermediate.includes('Próxima 2/3') || !intermediate.includes(nextDue) || !intermediate.includes('40,00') || intermediate.includes('Quitado')) {
    throw Error('INTERMEDIATE_STATUS_MISMATCH');
  }
  await openReceipt(installment, 2, 3, 4000, '80,00');
  await closeModal('.pagamento-modal');
  if ((await paymentsFor(installment.id)).length !== 1) throw Error('CANCELLED_RECEIPT_WROTE');
  await menu(installment, 'Ver histórico');
  await wait(`!!${select('.historico-financeiro-modal tbody tr')}`);
  const history = await evaluateCdp(client, `[...${select('.historico-financeiro-modal tbody tr')}.cells].map(cell => cell.textContent.trim())`);
  if (!history[1].includes('40,00') || history[4] !== '1') throw Error('INTERMEDIATE_HISTORY_MISMATCH');
  await closeModal('.historico-financeiro-modal');
  await menu(installment, 'Relatório do aluno');
  await wait(`!!${select('.relatorio-aluno-modal .financeiro-student-report-grid')}`);
  if (!(await evaluateCdp(client, `${select('.relatorio-aluno-modal .financeiro-student-report-grid')}.innerText`)).includes('40,00')) throw Error('INTERMEDIATE_REPORT_MISMATCH');
  await closeModal('.relatorio-aluno-modal');
  console.log('UI_INITIAL_INSTALLMENT_PASS contract=120.00 received=40.00 balance=80.00 next=2/3 history=verified student_report=verified receipt_cancel=no_write');

  const cash = await enroll('Inicial A Vista', '1185555' + attempt.slice(-4), cashPlan, 150);
  await finance(cash);
  await receive(cash, 1, 1, 15000, '150,00');
  if ((await evaluateCdp(client, `(${row(cash)}).querySelector('.table-button-success') !== null`))) throw Error('CASH_EXTRA_CHARGE');
  console.log('UI_INITIAL_CASH_PASS contract=150.00 received=150.00 extra_charge=false');

  async function openRenewal(planId, mode) {
    if (!(await evaluateCdp(client, `!!${select('.renovacao-plano-modal')}`))) {
      await menu(cash, 'Renovar plano');
    }
    await wait(`!!${select('.renovacao-plano-modal select')}`);
    await setField('.renovacao-plano-modal select', planId);
    // Distinct dates keep the initial cash contract and the final cash renewal distinguishable.
    const renewalStart = planId === cashPlan
      ? new Date(Date.UTC(year, month-1, day+1)).toISOString().slice(0,10)
      : startDate;
    await setField('.renovacao-plano-modal input[type="date"]', renewalStart);
    await setField('.renovacao-plano-modal select:has(option[value="integral"])', mode);
  }
  const confirm = '.renovacao-modal-footer button:last-child';
  await openRenewal(installmentPlan, 'nenhum');
  await closeModal('.renovacao-plano-modal');
  if ((await paymentsFor(cash.id)).length !== 1 || (await renewalsFor(cash.id)).length !== 0) throw Error('CANCELLED_RENEWAL_WROTE');

  // PGRST202 was reproduced against the previous schema in migration-api-local.mjs.
  // Replay that response in the UI to check the operator-facing message.
  await evaluateCdp(client, `(() => {
    const fetchOriginal = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const request = new URL(input.url || input, location.href);
      if (request.origin !== ${JSON.stringify(url.origin)} || !request.pathname.endsWith('/rpc/renovar_aluno_contrato_v2')) return fetchOriginal(input, init);
      window.fetch = fetchOriginal;
      return Promise.resolve(Response.json({code: 'PGRST202', message: 'Function absent from the schema cache'}, {status: 404}));
    };
  })()`);
  await openRenewal(installmentPlan, 'nenhum');
  await click(confirm);
  await wait(`document.body.innerText.includes('enquanto o serviço é atualizado') && !${select(confirm)}?.disabled`);
  if ((await paymentsFor(cash.id)).length !== 1 || (await renewalsFor(cash.id)).length !== 0) throw Error('UI_OLD_DB_UNSAFE_WRITE');
  await closeModal('.renovacao-plano-modal');
  console.log('UI_OLD_DB_MESSAGE_PASS pgrst202=visible writes=0');

  // The first RPC commits locally, but the browser loses its response. A retry must
  // reuse the operation key and observe the committed renewal exactly once.
  await evaluateCdp(client, `(() => {
    const fetchOriginal = window.fetch.bind(window);
    window.qaRenewalKeys = [];
    window.fetch = async (input, init) => {
      const url = new URL(input.url || input, location.href);
      if (url.origin !== ${JSON.stringify(url.origin)} || !url.pathname.endsWith('/rpc/renovar_aluno_contrato_v2')) return fetchOriginal(input, init);
      const body = JSON.parse(init?.body || await input.clone().text());
      window.qaRenewalKeys.push(body.p_event_key);
      const response = await fetchOriginal(input, init);
      if (window.qaRenewalKeys.length === 1 && response.ok) throw new TypeError('QA_LOST_RENEWAL_RESPONSE');
      return response;
    };
  })()`);
  await openRenewal(installmentPlan, 'nenhum');
  await click(confirm);
  await wait(`window.qaRenewalKeys.length===1 && !!${select(confirm)} && !${select(confirm)}.disabled`);
  if ((await renewalsFor(cash.id)).length !== 1 || (await paymentsFor(cash.id)).length !== 1) throw Error('LOST_RESPONSE_COMMIT_MISMATCH');
  await evaluateCdp(client, `(() => { const button = ${select(confirm)}; button.click(); button.click(); })()`);
  await wait(`!${select('.renovacao-plano-modal')}`);
  await wait(`!!(${row(cash)})`);
  const keys = await evaluateCdp(client, 'window.qaRenewalKeys');
  if (keys.length < 2 || new Set(keys).size !== 1 || (await renewalsFor(cash.id)).length !== 1 || (await paymentsFor(cash.id)).length !== 1) {
    throw Error('RENEWAL_RETRY_DUPLICATION');
  }
  const unpaid = await evaluateCdp(client, `(${row(cash)}).innerText`);
  if (!unpaid.includes('Próxima 1/3') || unpaid.includes('Quitado')) throw Error('PREVIOUS_CONTRACT_RECEIPT_SETTLED_RENEWAL');
  await openReceipt(cash, 1, 3, 4000, '120,00');
  await closeModal('.pagamento-modal');
  console.log('UI_RENEWAL_WITHOUT_PAYMENT_PASS cancelled=no_write lost_response=committed retry=same_key double_click=one_renewal');

  for (const [planId, total, expectedRenewals] of [[installmentPlan, 120, 2], [cashPlan, 150, 3]]) {
    // Use the normal Financeiro entry again after closing the receipt portal.
    // This also clears the browser-only response fault injection.
    await finance(cash);
    await openRenewal(planId, 'integral');
    await click(confirm);
    await wait(`!${select('.renovacao-plano-modal')}`);
    await wait(`!!(${row(cash)})`);
    const persisted = await api.from('aluno_contratos').select('valor,plano_id').eq('aluno_id', cash.id).eq('user_id', user).eq('status', 'ativo').single();
    const payments = await paymentsFor(cash.id);
    const events = await renewalsFor(cash.id);
    const expectedTotal = expectedRenewals === 2 ? 270 : 420;
    if (persisted.error || +persisted.data.valor !== total || persisted.data.plano_id !== planId || payments.length !== expectedRenewals ||
        payments.reduce((sum, payment) => sum + +payment.valor, 0) !== expectedTotal || events.length !== expectedRenewals ||
        new Set(events.map(event => event.event_key)).size !== expectedRenewals) throw Error('FULL_RENEWAL_PERSISTENCE_MISMATCH');
    console.log(`UI_FULL_RENEWAL_PASS plan=${planId === cashPlan ? 'cash' : 'installment'} contract=${total} receipt=${total}`);
  }
  const afterLedger = await ledgerTotals();
  const delta = afterLedger.map((amount, i) => Math.round((amount - beforeLedger[i]) * 100));
  if (delta.join(',') !== '46000,8000,27000,46000,8000') throw Error(`FINANCIAL_CONSUMER_DELTA_MISMATCH:${delta.join(',')}`);
  console.log('UI_FINANCIAL_CONSUMERS_PASS dashboard_receipts=460.00 evolution=460.00 receivables=80.00 finance_forecast=270.00 finance_received=460.00 finance_pending=80.00');
}
