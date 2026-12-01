import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

// This port belongs only to the disposable project from the migration rehearsal.
const url = 'http://127.0.0.1:56321';
const health = await (await fetch(`${url}/auth/v1/health`)).json();
assert.equal(health.name, 'GoTrue', 'ISOLATED_AUTH_NOT_READY');
const localRuntime = readFileSync('scripts/lib/local-supabase-runtime.mjs', 'utf8');
const key = name => localRuntime.match(new RegExp(`const ${name}\\s*=\\s*"([^"]+)"`))?.[1];
const publicKey = key('DEFAULT_LOCAL_ANON_KEY');
const client = (apiKey = publicKey) => createClient(url, apiKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const admin = client(key('DEFAULT_LOCAL_SERVICE_ROLE_KEY'));
const users = [];
const baseline = process.argv.includes('--baseline');
function checked(result, operation) {
  assert.ok(!result.error, `${operation}: ${result.error?.code ?? result.error?.status ?? 'UNKNOWN'}`);
  return result.data;
}
async function professional() {
  const email = `hotfix-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { user } = checked(await admin.auth.admin.createUser({ email, password, email_confirm: true }), 'CREATE_LOCAL_QA_USER');
  users.push(user.id);
  const api = client();
  checked(await api.auth.signInWithPassword({ email, password }), 'AUTH_LOCAL_QA_USER');
  return { id: user.id, api };
}
async function seed(professional, parcelado, value) {
  const { id, api } = professional;
  const plan = checked(await api.from('planos').insert({
    user_id: id, nome: `Fixture hotfix ${randomUUID().slice(0,8)}`, valor: value,
    permite_parcelamento: parcelado, quantidade_parcelas: parcelado ? 3 : 1,
    valor_parcela: parcelado ? 40 : value, duracao_meses: parcelado ? 3 : 1,
  }).select('id').single(), 'RLS_CREATE_PLAN');
  const student = checked(await api.from('alunos').insert({
    user_id: id, nome: 'Fixture hotfix', whatsapp: '', plano: plan.id,
    inicio: '2026-06-01', vencimento: '2026-09-01', valor: value,
  }).select('id').single(), 'RLS_CREATE_STUDENT');
  return { plan: plan.id, student: student.id, value };
}
function legacyArgs(fixture, receives, key = randomUUID()) {
  return {
    p_aluno_id: fixture.student, p_novo_plano_id: fixture.plan, p_novo_inicio: '2026-09-02',
    p_novo_vencimento: '2026-12-02', p_novo_valor: fixture.value, p_registrar_pagamento: receives,
    p_forma_pagamento: 'Pix', p_observacao: '', p_event_key: key,
  };
}
function v2Args(fixture) {
  const { p_registrar_pagamento: receives, ...other } = legacyArgs(fixture, true);
  return { ...other, p_modo_pagamento: receives ? 'primeira' : 'nenhum', p_valor_recebido: 40 };
}
async function countRows(api, table, student) {
  const result = await api.from(table).select('id', { count: 'exact', head: true }).eq('aluno_id', student);
  checked(result, `RLS_COUNT_${table}`);
  return result.count;
}
try {
  const owner = await professional();
  const other = await professional();
  const installment = await seed(owner, true, 120);
  const cash = await seed(owner, false, 150);
  const otherPlan = await seed(other, true, 120);
  const args = v2Args(installment);
  if (baseline) {
    const missing = await owner.api.rpc('renovar_aluno_contrato_v2', args);
    assert.equal(missing.error?.code, 'PGRST202', 'BASELINE_SHOULD_NOT_EXPOSE_V2');
    for (const table of ['pagamentos', 'aluno_contratos', 'acompanhamento_eventos']) {
      assert.equal(await countRows(owner.api, table, installment.student), 0);
    }
    console.log('COMPATIBILITY_NEW_CLIENT_OLD_DB SAFE_FAILURE code=PGRST202 writes=0');
  } else {
    assert.ok((await client().rpc('renovar_aluno_contrato_v2', args)).error, 'ANON_RPC_ALLOWED');
    assert.match((await other.api.rpc('renovar_aluno_contrato_v2', args)).error?.message ?? '', /ALUNO_NOT_FOUND/);
    assert.match((await owner.api.rpc('renovar_aluno_contrato_v2', { ...args, p_novo_plano_id: otherPlan.plan })).error?.message ?? '', /PLANO_NOT_FOUND/);
    assert.match((await owner.api.rpc('renovar_aluno_contrato', legacyArgs(installment, true))).error?.message ?? '', /LEGACY_INSTALLMENT_PAYMENT_UNSUPPORTED/);
    for (const table of ['pagamentos', 'aluno_contratos', 'acompanhamento_eventos']) {
      assert.equal(await countRows(owner.api, table, installment.student), 0);
    }
    checked(await owner.api.rpc('renovar_aluno_contrato', legacyArgs(installment, false)), 'LEGACY_NO_RECEIPT');
    assert.equal(await countRows(owner.api, 'pagamentos', installment.student), 0);
    checked(await owner.api.rpc('renovar_aluno_contrato', legacyArgs(cash, true)), 'LEGACY_CASH_RECEIPT');
    const cashReceipt = checked(await owner.api.from('pagamentos').select('valor').eq('aluno_id', cash.student).single(), 'RLS_LEGACY_CASH_RECEIPT');
    assert.equal(+cashReceipt.valor, 150);
    const first = checked(await owner.api.rpc('renovar_aluno_contrato_v2', args), 'V2_FIRST_RECEIPT');
    const replay = checked(await owner.api.rpc('renovar_aluno_contrato_v2', args), 'V2_REPLAY');
    assert.equal(replay.replayed, true);
    assert.equal(replay.payment_id, first.payment_id);
    const payment = checked(await owner.api.from('pagamentos').select('valor,parcela,total_parcelas').eq('aluno_id', installment.student).single(), 'RLS_V2_RECEIPT');
    assert.deepEqual([+payment.valor, payment.parcela, payment.total_parcelas], [40, '1', 3]);
    for (const table of ['pagamentos', 'aluno_contratos', 'acompanhamento_eventos']) {
      assert.equal(await countRows(other.api, table, installment.student), 0, `CROSS_OWNER_DATA_VISIBLE ${table}`);
    }
    console.log('COMPATIBILITY_OLD_CLIENT_NEW_DB SAFE_FAILURE installment=blocked unpaid=ok cash=ok');
    console.log('COMPATIBILITY_NEW_CLIENT_NEW_DB COMPATIBLE first_receipt=40.00 replay=same_id RLS=verified');
  }
} finally {
  // All rows live in a disposable local stack. Stop any client timers on exit.
  for (const id of users) {
    await admin.from('acompanhamento_eventos').delete().eq('user_id', id);
    await admin.auth.admin.deleteUser(id);
  }
}
process.exit(0);
