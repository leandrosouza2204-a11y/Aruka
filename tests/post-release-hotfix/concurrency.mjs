// Run only against the explicitly named local Supabase container.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const container = 'supabase_db_ConsultoriaFitness';
const owner = randomUUID();
const plan = randomUUID();
const students = Array.from({ length: 5 }, () => randomUUID());
const email = `hotfix-concurrency-${owner}@example.test`;

function sql(query) {
  return new Promise((resolve, reject) => {
    const p = spawn('docker', ['exec', '-i', container, 'psql', '-X', '-q', '-A', '-t', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'pipe'] });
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

async function pair(first, second) {
  const a = sql(first);
  await new Promise(resolve => setTimeout(resolve, 350));
  const b = sql(second);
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

main().catch(err => { console.error(err.message); process.exitCode = 1; });
