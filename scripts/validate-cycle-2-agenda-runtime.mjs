import { runPsql } from "./supabase-cycle-8-lib.mjs";

const sql = String.raw`
begin;
set local time zone 'UTC';
create extension if not exists pgtap with schema extensions;
select plan(57);

insert into auth.users (id, email) values
  ('20000000-0000-4000-8000-000000000001', 'agenda-prof-a@example.invalid'),
  ('20000000-0000-4000-8000-000000000002', 'agenda-prof-b@example.invalid')
on conflict (id) do nothing;
insert into public.perfis (id, user_id, nome, email, role, tipo_acesso, status) values
  ('20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Agenda A', 'agenda-prof-a@example.invalid', 'user', 'assinante', 'ativo'),
  ('20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Agenda B', 'agenda-prof-b@example.invalid', 'user', 'assinante', 'ativo')
on conflict (user_id) do nothing;
insert into public.alunos (id, user_id, nome, whatsapp, inicio, plano) values
  ('20000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000001', 'Aluno A1', '5511999990001', '2026-01-01', 'Teste'),
  ('20000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000001', 'Aluno A2', '5511999990002', '2026-01-01', 'Teste'),
  ('20000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-000000000002', 'Aluno B', '5511999990003', '2026-01-01', 'Teste')
on conflict (id) do nothing;

select is(
  has_table_privilege('authenticated', format('public.%I', table_name), privilege),
  false,
  format('authenticated cannot %s %s', privilege, table_name)
)
from unnest(array['agenda_series', 'agenda_compromissos', 'agenda_participantes', 'agenda_excecoes']) table_name
cross join unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER']) privilege;

select is(
  has_function_privilege('authenticated', signature, 'EXECUTE'),
  false,
  format('authenticated cannot execute %s', signature)
)
from unnest(array[
  'public.agenda_atualizar_compromisso(uuid,text,text,text,timestamptz,timestamptz,text,uuid[])',
  'public.agenda_atualizar_status(uuid,text)',
  'public.agenda_cancelar_compromisso(uuid,text)'
]) signature;

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);

select lives_ok($$select public.agenda_criar_compromisso('Avaliação', 'atendimento', '2026-10-21 10:00+00', '2026-10-21 11:00+00', '', array['20000000-0000-4000-8000-000000000011']::uuid[], null, '20000000-0000-4000-8000-000000000101', 'America/Sao_Paulo')$$, 'creates an appointment');
select is((select count(*)::int from public.agenda_compromissos where titulo = 'Avaliação'), 1, 'appointment is persisted once');
select is((select count(*)::int from public.agenda_participantes where aluno_id = '20000000-0000-4000-8000-000000000011'), 1, 'student is linked');
select lives_ok($$select public.agenda_criar_compromisso('Avaliação duplicada', 'atendimento', '2026-10-21 12:00+00', '2026-10-21 13:00+00', '', array['20000000-0000-4000-8000-000000000011']::uuid[], null, '20000000-0000-4000-8000-000000000101', 'America/Sao_Paulo')$$, 'idempotency replay succeeds');
select is((select count(*)::int from public.agenda_compromissos where client_request_id = '20000000-0000-4000-8000-000000000101'), 1, 'idempotency prevents duplicates');
select throws_ok($$select public.agenda_criar_compromisso('Conflito', 'pessoal', '2026-10-21 10:30+00', '2026-10-21 11:30+00', '', '{}'::uuid[], null, '20000000-0000-4000-8000-000000000102', 'America/Sao_Paulo')$$, '23P01', 'AGENDA_CONFLICT', 'overlap is rejected on the server');
select throws_ok($$select public.agenda_criar_compromisso('Conflito exato', 'pessoal', '2026-10-21 10:00+00', '2026-10-21 11:00+00', '', '{}'::uuid[], null, '20000000-0000-4000-8000-000000000107', 'America/Sao_Paulo')$$, '23P01', 'AGENDA_CONFLICT', 'exact overlap is rejected on the server');
select lives_ok($$select public.agenda_criar_compromisso('Pessoal', 'pessoal', '2026-10-21 12:00+00', '2026-10-21 13:00+00', '', '{}'::uuid[], null, '20000000-0000-4000-8000-000000000103', 'America/Sao_Paulo')$$, 'personal event needs no student');
select lives_ok($$select public.agenda_criar_compromisso('Turma', 'atendimento', '2026-10-21 14:00+00', '2026-10-21 15:00+00', '', array['20000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000012']::uuid[], null, '20000000-0000-4000-8000-000000000104', 'America/Sao_Paulo')$$, 'one event accepts multiple students');
select is((select count(*)::int from public.agenda_participantes p join public.agenda_compromissos c on c.id=p.compromisso_id where c.titulo='Turma'), 2, 'multiple participants are persisted');
select throws_ok($$select public.agenda_criar_compromisso('Aluno externo', 'atendimento', '2026-10-22 10:00+00', '2026-10-22 11:00+00', '', array['20000000-0000-4000-8000-000000000021']::uuid[], null, '20000000-0000-4000-8000-000000000105', 'America/Sao_Paulo')$$, '42501', 'AGENDA_STUDENT_OWNER_MISMATCH', 'cross-owner student is rejected');

select lives_ok($$
  select public.agenda_criar_compromisso(
    'Série MWF', 'atendimento', date_trunc('week', now()) + interval '14 days 10 hours',
    date_trunc('week', now()) + interval '14 days 11 hours', '',
    array['20000000-0000-4000-8000-000000000011']::uuid[],
    '{"frequencia":"dias_semana","intervalo":1,"dias_semana":[1,3,5],"quantidade":3}'::jsonb,
    '20000000-0000-4000-8000-000000000106', 'America/Sao_Paulo'
  )
$$, 'creates bounded future recurrence');
select is((select count(*)::int from public.agenda_compromissos where serie_id is not null), 3, 'recurrence materializes requested occurrences');
select is((select quantidade_ocorrencias from public.agenda_series where titulo='Série MWF'), 3, 'series records materialized count');

select lives_ok($$
  select public.agenda_editar_ocorrencia(
    id, updated_at, gen_random_uuid(), 'Série exceção', 'atendimento',
    inicio + interval '1 hour', fim + interval '1 hour', '',
    array['20000000-0000-4000-8000-000000000011']::uuid[]
  )
  from (select * from public.agenda_compromissos where serie_id is not null order by ocorrencia_original limit 1) target
$$, 'edits one occurrence');
select is((select count(*)::int from public.agenda_excecoes where acao='modificada'), 1, 'individual edit records an exception');
select lives_ok($$
  select public.agenda_editar_serie_protegida(
    id, public.agenda_previa_serie(id, 'editar'), gen_random_uuid(), 'Série atualizada', 'atendimento',
    inicio + interval '2 hours', fim + interval '2 hours', '',
    array['20000000-0000-4000-8000-000000000011','20000000-0000-4000-8000-000000000012']::uuid[]
  )
  from (select * from public.agenda_compromissos where serie_id is not null and is_exception=false order by ocorrencia_original limit 1) target
$$, 'updates remaining series occurrences');
select is((select titulo from public.agenda_compromissos where is_exception order by ocorrencia_original limit 1), 'Série exceção', 'series update preserves prior exception');
select is((select count(*)::int from public.agenda_participantes p join public.agenda_compromissos c on c.id=p.compromisso_id where c.titulo='Série atualizada'), 4, 'series update replaces participants for two remaining occurrences');

select lives_ok($$select public.agenda_transicionar_status(id, 'concluido', updated_at, gen_random_uuid()) from public.agenda_compromissos where titulo='Avaliação'$$, 'marks appointment complete');
select is((select status from public.agenda_compromissos where titulo='Avaliação'), 'concluido', 'completion status persists');
select lives_ok($$select public.agenda_transicionar_status(id, 'cancelado', updated_at, gen_random_uuid()) from public.agenda_compromissos where titulo='Pessoal'$$, 'cancels one standalone commitment');
select is((select status from public.agenda_compromissos where titulo='Pessoal'), 'cancelado', 'standalone cancellation is persisted logically');
select lives_ok($$select public.agenda_transicionar_status(id, 'cancelado', updated_at, gen_random_uuid()) from (select * from public.agenda_compromissos where titulo='Série atualizada' order by inicio limit 1) target$$, 'cancels one recurring occurrence');
select is((
  select count(*)::int from public.agenda_eventos e
  join public.agenda_compromissos c on c.id = e.compromisso_id
  where c.serie_id is not null and e.tipo = 'status' and e.status_novo = 'cancelado'
), 1, 'individual cancellation writes one status event');
select is((select count(*)::int from public.agenda_compromissos where serie_id is not null and status='cancelado'), 1, 'only the selected recurring occurrence is cancelled');
select is((select count(*)::int from public.agenda_compromissos where serie_id is not null and status<>'cancelado'), 2, 'remaining recurring occurrences are preserved');
select is((
  select (public.agenda_previa_serie(id, 'editar')->>'afetados')::int
  from public.agenda_compromissos where titulo = 'Série atualizada' and status = 'agendado'
), 1, 'series preview excludes the cancelled occurrence and the individually edited exception');

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
select is((select count(*)::int from public.agenda_compromissos), 0, 'professional B cannot read professional A agenda');

reset role;
set local role anon;
select throws_ok($$select count(*) from public.agenda_compromissos$$, '42501', null, 'anon cannot read agenda');
reset role;
select * from finish();
rollback;
`;

const result = runPsql(process.cwd(), sql, { timeoutMs: 180000, throwOnError: false });
process.stdout.write(result.stdout);
process.stderr.write(result.stderr);
if (result.status !== 0 || /not ok/i.test(result.stdout)) process.exit(1);
console.log("CYCLE_2_AGENDA_RUNTIME=PASS");
