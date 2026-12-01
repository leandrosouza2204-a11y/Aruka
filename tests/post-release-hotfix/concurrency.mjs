// Run only against the explicitly named local Supabase container.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const container = 'supabase_db_ConsultoriaFitness';
const owner = randomUUID();
const plan = randomUUID();
const students = Array.from({ length: 5 }, () => randomUUID());
const email = `hotfix-concurrency-${owner}@example.test`;

function sql(query, vars = []) {
  return new Promise((resolve, reject) => {
    const p = spawn('docker', ['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', ...vars], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    p.stdout.on('data', chunk => { out += chunk; });
    p.stderr.on('data', chunk => { err += chunk; });
    p.on('error', reject);
    p.on('close', code => resolve({ code, out: out.trim(), err: err.trim() }));
    p.stdin.end(query);
  });
}

function call(student, key, mode = 'primeira', held = false) {
  const value = mode === 'primeira' ? '109.90' : '659.40';
  return `begin; set local lock_timeout='8s'; set local statement_timeout='12s'; select set_config('request.jwt.claim.sub','${owner}',true); select public.renovar_aluno_contrato_v2('${student}','${plan}',current_date,current_date+180,659.40,'${mode}',${value},'Pix','','${key}'); ${held ? 'select pg_sleep(2);' : ''} commit;`;
}

async function pair(first, second, vars = []) {
  const a = sql(first, vars);
  await new Promise(resolve => setTimeout(resolve, 350));
  const b = sql(second, vars);
  return Promise.all([a, b]);
}

async function main() {
  let setup = await sql(`begin;
    insert into auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at) values ('${owner}','00000000-0000-0000-0000-000000000000','authenticated','authenticated','${email}','',now(),now(),now());
    insert into public.planos (id,user_id,nome,duracao_meses,valor,permite_parcelamento,quantidade_parcelas,valor_parcela,intervalo_parcelas_meses,ativo) values ('${plan}','${owner}','Fixture concorrência',6,659.40,true,6,109.90,1,true);
    insert into public.alunos (id,user_id,nome,whatsapp,inicio,vencimento,plano,valor,status,acompanhamento_status,acompanhamento_motivo,acompanhamento_motivo_detalhe) values ${students.map((id, i) => `('${id}','${owner}','Fixture ${i}','00000000000',current_date,current_date+30,'${plan}',659.40,'Ativo','ativo','','')`).join(',')}; commit;`);
  assert.equal(setup.code, 0, setup.err);
  try {
    const same = await pair(call(students[0], 'concurrent-same', 'primeira', true), call(students[0], 'concurrent-same'));
    assert.deepEqual(same.map(x => x.code), [0, 0], JSON.stringify(same));
    assert.match(same[1].out, /"replayed": true/);
    const conflict = await pair(call(students[1], 'concurrent-conflict', 'primeira', true), call(students[1], 'concurrent-conflict', 'integral'));
    assert.equal(conflict[0].code, 0, conflict[0].err);
    assert.notEqual(conflict[1].code, 0);
    assert.match(conflict[1].err, /IDEMPOTENCY_KEY_CONFLICT/);
    const distinct = await pair(call(students[2], 'concurrent-distinct-a', 'primeira', true), call(students[2], 'concurrent-distinct-b'));
    assert.deepEqual(distinct.map(x => x.code), [0, 0], JSON.stringify(distinct));
    const independent = await pair(call(students[3], 'concurrent-independent-a', 'primeira', true), call(students[4], 'concurrent-independent-b'));
    assert.deepEqual(independent.map(x => x.code), [0, 0], JSON.stringify(independent));
    const retry = await sql(call(students[0], 'concurrent-same'));
    assert.equal(retry.code, 0, retry.err);
    assert.match(retry.out, /"replayed": true/);
    const counts = await sql(`select json_build_object('contracts',(select count(*) from public.aluno_contratos where user_id='${owner}'),'payments',(select count(*) from public.pagamentos where user_id='${owner}'),'events',(select count(*) from public.acompanhamento_eventos where user_id='${owner}'),'sum',(select sum(valor) from public.pagamentos where user_id='${owner}'));`);
    assert.equal(counts.code, 0, counts.err);
    const actual = JSON.parse(counts.out);
    assert.deepEqual(actual, { contracts: 6, payments: 6, events: 6, sum: 659.4 });
    console.log('CONCURRENCY_PASS same_key=1 conflict=rejected distinct_keys=2 different_students=2 retry=replayed contracts=6 payments=6 events=6 received=659.40');
  } finally {
    // The generated user and email identify only this test fixture; foreign keys cascade.
    const cleanup = await sql(`delete from auth.users where id='${owner}' and email='${email}';`);
    if (cleanup.code !== 0) throw new Error(`SYNTHETIC_CLEANUP_FAILED: ${cleanup.err}`);
  }
}

async function repairMain() {
  const syntheticUser='c0000000-0000-4000-8000-000000000001';
  const exists=await sql(`select count(*) from auth.users where id='${syntheticUser}';`);
  assert.equal(exists.out,'0','SYNTHETIC_ID_ALREADY_EXISTS');
  const today=await sql('select current_date;');
  assert.match(today.out,/^\d{4}-\d{2}-\d{2}$/);
  const fixture=readFileSync('tests/post-release-hotfix/historical-candidate-fixture.sql','utf8')+'\ncommit;';
  const setup=await sql(fixture);
  assert.equal(setup.code,0,setup.err);
  const pairs={owner_id:syntheticUser,student_id:'c0000000-0000-4000-8000-000000000003',contract_id:'c0000000-0000-4000-8000-000000000004',event_id:'c0000000-0000-4000-8000-000000000006',payment_id:'c0000000-0000-4000-8000-000000000005',executor_login:'postgres',approval_ref:'local-fixture-apply',operation_id:randomUUID(),action:'apply',recovery_approval_ref:'',payment_date:today.out,payment_method:'Pix',old_value:'659.40',new_value:'109.90',old_count:'1',new_count:'6',expected_payment_count:'5',expected_history_total:'1099.00'};
  const variables=(override={})=>Object.entries({...pairs,...override}).flatMap(([key,value])=>['-v',`${key}=${value}`]);
  const vars=variables();
  const template=readFileSync('reports/post-release-hotfix/repair-payment-template.sql','utf8');
  const marker=`hotfix-repair-${randomUUID()}`;
  const held=template.replace(/commit;\s*$/,`set local application_name='${marker}';\nselect pg_sleep(5);\ncommit;`);
  async function whileLocked(query) {
    const first=sql(held,vars);
    try {
      for (let attempt=0; attempt<20; attempt++) {
        const ready=await sql(`select count(*) from pg_stat_activity where application_name='${marker}' and wait_event='PgSleep';`);
        if (ready.out==='1') return Promise.all([first,sql(query,vars)]);
        await new Promise(resolve=>setTimeout(resolve,150));
      }
      throw new Error('REPAIR_LOCK_WAS_NOT_OBSERVED');
    } finally {
      await first;
    }
  }
  try {
    const wrongIdentity=await sql(template,variables({executor_login:'authenticated'}));
    assert.notEqual(wrongIdentity.code,0);
    assert.match(wrongIdentity.err,/REPAIR_EXECUTOR_MISMATCH/);
    const missingBackup=await sql(template,variables({action:'recover',recovery_approval_ref:'local-fixture-recovery'}));
    assert.notEqual(missingBackup.code,0);
    assert.match(missingBackup.err,/REPAIR_AUDIT_NOT_FOUND/);
    const same=await whileLocked(template);
    assert.deepEqual(same.map(x=>x.code),[0,0],JSON.stringify(same));
    assert.match(same.map(x=>x.err).join('\n'),/ALREADY_APPLIED/);
    const check=await sql(`select count(*)||'|'||coalesce(sum(valor),0) from public.pagamentos where aluno_id='${pairs.student_id}'; select count(*) from public.admin_logs where entidade_id='${pairs.payment_id}';`);
    assert.match(check.out,/5\|549\.50\s+1/);
    const insert=`begin; set local statement_timeout='1s'; insert into public.pagamentos(user_id,aluno_id,plano,valor,data_pagamento,forma_pagamento,parcela,total_parcelas,tipo_movimento,vencimento_novo) values ('${syntheticUser}','${pairs.student_id}','Fixture audit',1,current_date,'Pix','6',6,'pagamento_parcela',current_date+180); commit;`;
    const simultaneous=await whileLocked(insert);
    assert.equal(simultaneous[0].code,0,simultaneous[0].err);
    assert.notEqual(simultaneous[1].code,0,'CONCURRENT_NEW_PAYMENT_NOT_BLOCKED');
    assert.match(simultaneous[1].err,/statement timeout/);
    const updateTarget=`begin; set local statement_timeout='1s'; update public.pagamentos set valor=valor+0.01 where id='${pairs.payment_id}'; commit;`;
    const conflictingUpdate=await whileLocked(updateTarget);
    assert.equal(conflictingUpdate[0].code,0,conflictingUpdate[0].err);
    assert.notEqual(conflictingUpdate[1].code,0,'CONCURRENT_TARGET_UPDATE_NOT_BLOCKED');
    assert.match(conflictingUpdate[1].err,/statement timeout/);
    const changed=await sql(`update public.pagamentos set valor=valor+0.01 where aluno_id='${pairs.student_id}' and parcela='2';`);
    assert.equal(changed.code,0,changed.err);
    const staleRetry=await sql(template,vars);
    assert.notEqual(staleRetry.code,0,'CHANGED_HISTORY_ACCEPTED');
    assert.match(staleRetry.err,/PAYMENT_HISTORY_CHANGED/);
    console.log('REPAIR_CONCURRENCY_PASS same_key=one_audit new_payment=blocked target_update=blocked changed_history=rejected');
    const recover=variables({action:'recover',recovery_approval_ref:'local-fixture-recovery'});
    const staleRecovery=await sql(template,recover);
    assert.notEqual(staleRecovery.code,0);
    assert.match(staleRecovery.err,/PAYMENT_HISTORY_CHANGED/);
    const restoreFixture=await sql(`update public.pagamentos set valor=109.90 where aluno_id='${pairs.student_id}' and parcela='2';`);
    assert.equal(restoreFixture.code,0,restoreFixture.err);
    const missingApproval=await sql(template,variables({action:'recover'}));
    assert.notEqual(missingApproval.code,0);
    assert.match(missingApproval.err,/REPAIR_APPROVAL_REFERENCE_REQUIRED/);
    const reversal=await sql(template,recover);
    assert.equal(reversal.code,0,reversal.err);
    assert.match(reversal.err,/REPAIR_RECOVERED_ONE_PAYMENT/);
    const repeatedRecovery=await sql(template,recover);
    assert.equal(repeatedRecovery.code,0,repeatedRecovery.err);
    assert.match(repeatedRecovery.err,/ALREADY_RECOVERED/);
    const duplicateApply=await sql(template,vars);
    assert.notEqual(duplicateApply.code,0);
    assert.match(duplicateApply.err,/REPAIR_PREVIOUSLY_RECOVERED/);
    const final=await sql(`select count(*)||'|'||sum(valor) from public.pagamentos where aluno_id='${pairs.student_id}'; select count(*) from public.admin_logs where entidade_id='${pairs.payment_id}' and admin_user_id is null and dados_novos->>'executor_login'='postgres';`);
    assert.match(final.out,/5\|1099\.00\s+2/);
    console.log('REPAIR_RECOVERY_PASS identity=database_login missing_approval=rejected stale_history=rejected rollback_after_commit=one_payment auditable_replay=true');
  } finally {
    const cleanup=await sql(`begin; delete from public.admin_logs where entidade_id='${pairs.payment_id}' and target_user_id='${syntheticUser}' and exists(select 1 from auth.users where id='${syntheticUser}' and email='audit-fixture@example.test'); delete from auth.users where id='${syntheticUser}' and email='audit-fixture@example.test'; commit;`);
    if(cleanup.code!==0) throw new Error(`SYNTHETIC_CLEANUP_FAILED: ${cleanup.err}`);
  }
}

(process.argv.includes('--repair') ? repairMain() : main()).catch(err => { console.error(err.message); process.exitCode = 1; });
