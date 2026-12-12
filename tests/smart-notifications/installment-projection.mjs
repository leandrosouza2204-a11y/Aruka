import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { filtrarPagamentosContratoAtual } from '../../src/features/financeiro/utils/contractPayments.js';
import { calcularSituacaoParcelamento } from '../../src/features/financeiro/utils/parcelamento.js';

process.env.TZ = 'America/Sao_Paulo';
const database = 'aruka-smart-notifications-qa-db';
function docker(args, input) {
  const result = spawnSync('docker', args, { input, encoding: 'utf8', timeout: 30_000, windowsHide: true });
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  return result.stdout.trim();
}
const [stack] = JSON.parse(docker(['inspect', database]));
assert.equal(stack.Config.Labels['aruka.scope'], 'smart-notifications-qa');
assert.equal(stack.HostConfig.NetworkMode, 'aruka-smart-notifications-qa-net');
assert.deepEqual(stack.HostConfig.PortBindings['5432/tcp'], [{ HostIp: '127.0.0.1', HostPort: '46422' }]);

const sqlValue = value => value == null ? 'null' : "'" + String(value).replaceAll("'", "''") + "'";
const values = row => '(' + row.map(sqlValue).join(',') + ')';
const insert = (table, columns, rows) => rows.length ?
  'insert into ' + table + '(' + columns + ') values ' + rows.map(values).join(',') + ';' : '';
const owners = [randomUUID(), randomUUID()];
const plans = owners.map(() => randomUUID());
const session = randomUUID();
const today = '2026-12-12';
const studentBase = { inicio: '2026-10-31', vencimento: '2027-01-31', valor: 300 };
const active = { inicio: studentBase.inicio, vencimento: studentBase.vencimento, status: 'ativo', createdAt: '2026-10-31T13:00:00Z' };
const old = { inicio: '2026-07-31', vencimento: active.vencimento, status: 'renovado', createdAt: '2026-07-31T13:00:00Z' };
const payment = (parcela, valor, overrides = {}) => ({
  parcela, valor, dataPagamento: '2026-11-04', vencimentoParcela: '2026-10-31',
  vencimentoNovo: active.vencimento, createdAt: '2026-11-04T13:00:00Z', ...overrides,
});
const first = payment(1, 100);
const second = payment(2, 100);
const cases = [
  { name: 'sem pagamento' },
  { name: 'pagamento integral', payments: [payment(1, 300)] },
  { name: 'primeira parcela e fim de mês', payments: [first] },
  { name: 'parcela intermediária', payments: [first, second] },
  { name: 'última parcela', payments: [first, second, payment(3, 100)] },
  { name: 'antecipado com competência inequívoca', payments: [payment(1, 100, { dataPagamento: '2026-10-20' })] },
  { name: 'pagamento parcial', payments: [payment(1, 35)] },
  { name: 'todas numeradas com saldo de centavos', payments: [first, second, payment(3, 99.99)] },
  { name: 'vencida', payments: [first], date: '2026-12-12' },
  { name: 'vence hoje', payments: [first], date: '2026-11-30' },
  { name: 'renovação sem recebimento', contracts: [active, old] },
  { name: 'renovação com recebimento', contracts: [active, old], payments: [first] },
  { name: 'vencimento alterado', student: { vencimento: '2027-02-04' }, payments: [first] },
  { name: 'histórico com vencimento coincidente', contracts: [active, old],
    payments: [payment(1, 300, { createdAt: '2026-10-31T12:59:00Z' })] },
  { name: 'pagamento legado com competência anterior', payments: [payment(1, 300, { vencimentoNovo: null, vencimentoParcela: '2026-09-30' })] },
  { name: 'contrato encerrado', contracts: [{ ...active, status: 'encerrado' }], excluded: true },
  { name: 'segundo profissional', ownerIndex: 1, payments: [first, second] },
];

const setup = [
  'begin;',
  insert('auth.users', 'id,email', owners.map((id, i) => [id, id + '-installment-' + i + '@example.invalid'])),
  insert('auth.sessions', 'id,user_id', [[session, owners[0]]]),
  insert('public.perfis', 'user_id,nome,role,tipo_acesso,status', owners.map(id => [id, 'QA Parcelas', 'user', 'beta', 'ativo'])),
  insert('public.planos', 'id,user_id,nome,permite_parcelamento,quantidade_parcelas,intervalo_parcelas_meses',
    plans.map((id, i) => [id, owners[i], 'Plano QA em três parcelas', true, 3, i + 1])),
  insert('public.smart_notification_preferences', 'professional_id,push_enabled', [[owners[0], true]]),
  insert('private.smart_push_subscriptions', 'professional_id,session_id,endpoint,p256dh,auth_secret',
    [[owners[0], session, 'https://fcm.googleapis.com/fcm/send/qa-' + session, 'B' + 'a'.repeat(86), 'a'.repeat(22)]]),
];
const checks = [];
const expected = [];
for (const scenario of cases) {
  const i = scenario.ownerIndex ?? 0;
  const owner = owners[i];
  const id = randomUUID();
  const alumno = { ...studentBase, ...scenario.student };
  const contracts = (scenario.contracts ?? [active]).map(item => ({ ...item, id: randomUUID() }));
  const source = contracts[0].id;
  const payments = scenario.payments ?? [];
  const date = scenario.date ?? today;
  setup.push(
    insert('public.alunos', 'id,user_id,nome,whatsapp,plano,inicio,vencimento,valor',
      [[id, owner, 'Aluno sintético', '', plans[i], alumno.inicio, alumno.vencimento, alumno.valor]]),
    insert('public.aluno_contratos', 'id,user_id,aluno_id,inicio,vencimento,status,created_at',
      contracts.map(c => [c.id, owner, id, c.inicio, c.vencimento, c.status, c.createdAt])),
    insert('public.pagamentos', 'user_id,aluno_id,parcela,valor,data_pagamento,vencimento_parcela,vencimento_novo,created_at',
      payments.map(p => [owner, id, p.parcela, p.valor, p.dataPagamento, p.vencimentoParcela, p.vencimentoNovo, p.createdAt])),
  );
  const eligible = filtrarPagamentosContratoAtual(alumno, payments, contracts);
  const canonical = calcularSituacaoParcelamento({
    aluno: alumno, plano: { intervaloParcelasMeses: i + 1 }, pagamentos: eligible, totalParcelas: 3, hoje: date,
  });
  expected.push(scenario.excluded ? null : {
    next_installment: canonical.proximaParcela,
    due_on: canonical.proximoVencimento || null,
    settled: canonical.quitado,
    outstanding_cents: Math.max(0, 30000 - eligible.reduce((total, p) => total + Math.round(p.valor * 100), 0)),
    overdue: canonical.vencido,
  });
  const projection = (recipient) => 'private.smart_installment_projection' +
    values([source, recipient, date]);
  checks.push("select coalesce((select row_to_json(p)::text from " + projection(owner) + " p),'null');");
  if (i === 1) checks.push("select coalesce((select row_to_json(p)::text from " + projection(owners[0]) + " p),'null');");
  if (['sem pagamento', 'renovação sem recebimento'].includes(scenario.name)) {
    const renew = scenario.name === 'renovação sem recebimento';
    const mutation = renew ? `
      update public.aluno_contratos set status='renovado' where id='${source}';
      update public.alunos set inicio='2026-11-01', vencimento='2027-02-01' where id='${id}';
      ${insert('public.aluno_contratos', 'user_id,aluno_id,inicio,vencimento,status,created_at',
        [[owner, id, '2026-11-01', '2027-02-01', 'ativo', '2026-11-01T12:00:00Z']])}` :
      insert('public.pagamentos', 'user_id,aluno_id,parcela,valor,data_pagamento,vencimento_novo',
        [[owner, id, 1, 300, '2026-11-01', active.vencimento]]);
    checks.push(`do $$ begin
      perform private.smart_installment_cycle('2026-11-01 12:00:00Z','2026-10-01 12:00:00Z',100);
      if not exists (select 1 from public.smart_notifications n
        join private.smart_notification_deliveries d on d.notification_id=n.id
        where n.professional_id='${owner}' and n.event_type='installment_overdue'
          and n.target_path='/financeiro?alunoId=${id}' and n.resolved_at is null
          and private.smart_push_ready(d,'2026-11-01 12:00:00Z')='2026-11-01 12:00:00Z') then
        raise exception 'Aviso vencido não materializado ou inelegível';
      end if;
      ${mutation}
      if exists (select 1 from public.smart_notifications n
        join private.smart_notification_deliveries d on d.notification_id=n.id
        where n.target_path='/financeiro?alunoId=${id}' and n.event_type='installment_overdue'
          and private.smart_push_ready(d,'2026-11-01 12:01:00Z') is not null) then
        raise exception 'Revalidação antes do envio aceitou uma parcela obsoleta';
      end if;
      perform private.smart_installment_cycle('2026-11-01 12:01:00Z','2026-10-01 12:00:00Z',100);
      if not exists (select 1 from public.smart_notifications n
        join private.smart_notification_deliveries d on d.notification_id=n.id
        where n.professional_id='${owner}' and n.event_type='installment_overdue'
          and n.target_path='/financeiro?alunoId=${id}' and n.resolved_at is not null and d.state='cancelled') then
        raise exception 'Alteração não invalidou o aviso mantendo o histórico e cancelando a entrega';
      end if;
    end $$;`);
  }
}

const input = [...setup, ...checks, 'rollback;'].join('\n') + '\n';
const actual = docker(['exec', '-i', database, 'psql', '-U', 'postgres', '-d', 'postgres', '-XAtq', '-v', 'ON_ERROR_STOP=1'], input)
  .split(/\r?\n/).map(row => JSON.parse(row));
assert.equal(actual.length, expected.length + 1);
cases.forEach((scenario, i) => assert.deepEqual(actual[i], expected[i], scenario.name));
assert.equal(actual.at(-1), null, 'outro proprietário não recebe projeção');
console.log('PASS: 17 cases matched Financeiro, owner isolation, and delivery invalidation after payment and renewal');
