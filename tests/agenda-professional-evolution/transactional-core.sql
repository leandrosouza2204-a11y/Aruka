-- Synthetic-only test: invoke with ON_ERROR_STOP against an isolated test DB.
-- Administrative transaction tests. Role-scoped assertions are separate below.
begin;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into public.agenda_compromissos (id,profissional_id,titulo,tipo,inicio,fim)
values ('22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','Teste sintetico','pessoal',now()+interval '1 hour',now()+interval '2 hours');
do $$
declare v public.agenda_compromissos%rowtype; r public.agenda_compromissos%rowtype; s public.agenda_compromissos%rowtype;
begin
 select * into v from public.agenda_compromissos where id='22222222-2222-4222-8222-222222222222';
 begin
   perform public.agenda_transicionar_status(v.id,'falta',v.updated_at,'33333333-3333-4333-8333-333333333333',null,null);
   raise exception 'expected temporal rejection';
 exception when sqlstate '22023' then if sqlerrm <> 'AGENDA_NOT_FINISHED' then raise; end if; end;
 r := public.agenda_transicionar_status(v.id,'confirmado',v.updated_at,'44444444-4444-4444-8444-444444444444',null,'resposta do aluno');
 if r.status <> 'confirmado' or r.confirmacao_autor <> '11111111-1111-4111-8111-111111111111' then raise exception 'confirmation failed'; end if;
 perform public.agenda_transicionar_status(v.id,'confirmado',v.updated_at,'44444444-4444-4444-8444-444444444444',null,'resposta do aluno');
 begin
   perform public.agenda_transicionar_status(v.id,'confirmado',v.updated_at,'44444444-4444-4444-8444-444444444444',null,'outra origem');
   raise exception 'expected reused request rejection';
 exception when sqlstate '22023' then if sqlerrm <> 'AGENDA_REQUEST_ID_REUSED' then raise; end if; end;
 if (select count(*) from public.agenda_eventos where compromisso_id=v.id) <> 1 then raise exception 'replay duplicated'; end if;
 s := public.agenda_reagendar_ocorrencia(v.id,r.updated_at,'77777777-7777-4777-8777-777777777777',r.inicio+interval '1 day',r.fim+interval '1 day',null);
 if s.status <> 'agendado' or s.confirmacao_em is not null then raise exception 'confirmation was not invalidated'; end if;
 if not exists (select 1 from public.agenda_eventos where compromisso_id=v.id and tipo='reagendamento' and confirmacao_origem_anterior='resposta do aluno') then raise exception 'confirmation history missing'; end if;
 perform public.agenda_reagendar_ocorrencia(v.id,r.updated_at,'77777777-7777-4777-8777-777777777777',r.inicio+interval '1 day',r.fim+interval '1 day',null);
 if (select count(*) from public.agenda_eventos where compromisso_id=v.id and tipo='reagendamento') <> 1 then raise exception 'reschedule replay duplicated'; end if;
 begin
   perform public.agenda_reagendar_ocorrencia(v.id,r.updated_at,'88888888-8888-4888-8888-888888888888',r.inicio+interval '2 days',r.fim+interval '2 days',null);
   raise exception 'expected stale rejection';
 exception when sqlstate 'PT409' then if sqlerrm <> 'AGENDA_STALE_VERSION' then raise; end if; end;
 r := public.agenda_transicionar_status(v.id,'cancelado',s.updated_at,'99999999-9999-4999-8999-999999999999',null,null);
 begin
   perform public.agenda_transicionar_status(v.id,'agendado',r.updated_at,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,null);
   raise exception 'expected correction reason rejection';
 exception when sqlstate '22023' then if sqlerrm <> 'AGENDA_CORRECTION_REQUIRED' then raise; end if; end;
 s := public.agenda_transicionar_status(v.id,'agendado',r.updated_at,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Correção de teste',null);
 if s.status <> 'agendado' or not exists (select 1 from public.agenda_eventos where compromisso_id=v.id and tipo='correcao' and motivo='Correção de teste') then raise exception 'correction failed'; end if;
 perform set_config('request.jwt.claim.sub','55555555-5555-4555-8555-555555555555',true);
 begin
   perform public.agenda_transicionar_status(v.id,'cancelado',s.updated_at,'66666666-6666-4666-8666-666666666666',null,null);
   raise exception 'expected ownership rejection';
 exception when no_data_found then null; end;
end $$;

-- The state machine permits realization once a session starts, and a no-show
-- only once the planned session ends. These positive fixtures are synthetic.
insert into public.agenda_compromissos (id, profissional_id, titulo, tipo, inicio, fim) values
 ('ff111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'Em curso QA', 'pessoal', now() - interval '20 minutes', now() + interval '40 minutes'),
 ('ff222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'Encerrado QA', 'pessoal', now() - interval '8 hours', now() - interval '7 hours');
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare em_curso public.agenda_compromissos%rowtype; encerrado public.agenda_compromissos%rowtype;
begin
 select * into strict em_curso from public.agenda_compromissos where id='ff111111-1111-4111-8111-111111111111';
 select * into strict encerrado from public.agenda_compromissos where id='ff222222-2222-4222-8222-222222222222';
 if (public.agenda_transicionar_status(em_curso.id,'concluido',em_curso.updated_at,gen_random_uuid())).status <> 'concluido'
   or (public.agenda_transicionar_status(encerrado.id,'falta',encerrado.updated_at,gen_random_uuid())).status <> 'falta' then
   raise exception 'allowed temporal classification did not persist';
 end if;
end $$;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
insert into public.agenda_compromissos (id,profissional_id,titulo,tipo,inicio,fim)
values ('aaaaaaaa-1111-4111-8111-111111111111','11111111-1111-4111-8111-111111111111','Original','pessoal',now()+interval '5 hour',now()+interval '6 hours');
do $$
declare v public.agenda_compromissos%rowtype; r public.agenda_compromissos%rowtype; s public.agenda_compromissos%rowtype;
begin
 select * into v from public.agenda_compromissos where id='aaaaaaaa-1111-4111-8111-111111111111';
 r := public.agenda_transicionar_status(v.id,'confirmado',v.updated_at,'11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,'resposta');
 s := public.agenda_editar_ocorrencia(v.id,r.updated_at,'22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Editado','pessoal',r.inicio,r.fim,'nota',array[]::uuid[],null);
 if s.status <> 'confirmado' or s.confirmacao_origem <> 'resposta' then raise exception 'metadata edit invalidated confirmation'; end if;
 if exists (select 1 from public.agenda_eventos where compromisso_id=v.id and tipo='reagendamento') then raise exception 'spurious reschedule'; end if;
 perform public.agenda_editar_ocorrencia(v.id,r.updated_at,'22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Editado','pessoal',r.inicio,r.fim,'nota',array[]::uuid[],null);
 begin
   perform public.agenda_editar_ocorrencia(v.id,r.updated_at,'22222222-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Alterado','pessoal',r.inicio,r.fim,'nota',array[]::uuid[],null);
   raise exception 'expected edit replay rejection';
 exception when sqlstate '22023' then if sqlerrm <> 'AGENDA_REQUEST_ID_REUSED' then raise; end if; end;
 r := public.agenda_editar_ocorrencia(v.id,s.updated_at,'33333333-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Editado','pessoal',s.inicio+interval '1 day',s.fim+interval '1 day','nota',array[]::uuid[],null);
 if r.status <> 'agendado' or not exists (select 1 from public.agenda_eventos where compromisso_id=v.id and tipo='reagendamento') then raise exception 'edit did not record reschedule'; end if;
 s := public.agenda_transicionar_status(v.id,'cancelado',r.updated_at,'44444444-aaaa-4aaa-8aaa-aaaaaaaaaaaa',null,null);
 begin
   perform public.agenda_editar_ocorrencia(v.id,s.updated_at,'55555555-aaaa-4aaa-8aaa-aaaaaaaaaaaa','Editado','pessoal',s.inicio,s.fim,'nota',array[]::uuid[],null);
   raise exception 'expected final-state rejection';
 exception when sqlstate '22023' then if sqlerrm <> 'AGENDA_FINAL_STATE' then raise; end if; end;
end $$;
insert into public.agenda_series (id, profissional_id, titulo, tipo, frequencia, primeiro_inicio, duracao_minutos, limite_ocorrencias, client_request_id)
values ('aaaaaaaa-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111','Serie sintetica','pessoal','semanal',now()+interval '10 days',60,4,'88888888-2222-4222-8222-222222222222');
insert into public.agenda_compromissos (id, profissional_id, serie_id, ocorrencia_original, titulo, tipo, inicio, fim, status, is_exception) values
('aaaaaaaa-3333-4333-8333-333333333333','11111111-1111-4111-8111-111111111111','aaaaaaaa-2222-4222-8222-222222222222',now()+interval '10 days','Futura','pessoal',now()+interval '10 days',now()+interval '10 days 1 hour','agendado',false),
('aaaaaaaa-4444-4444-8444-444444444444','11111111-1111-4111-8111-111111111111','aaaaaaaa-2222-4222-8222-222222222222',now()+interval '11 days','Excecao','pessoal',now()+interval '11 days',now()+interval '11 days 1 hour','agendado',true),
('aaaaaaaa-5555-4555-8555-555555555555','11111111-1111-4111-8111-111111111111','aaaaaaaa-2222-4222-8222-222222222222',now()-interval '2 days','Passado','pessoal',now()-interval '2 days',now()-interval '1 day 23 hours','concluido',false);
do $$
declare p jsonb; result jsonb; original public.agenda_compromissos%rowtype; confirmed public.agenda_compromissos%rowtype;
begin
 select * into original from public.agenda_compromissos where id='aaaaaaaa-3333-4333-8333-333333333333';
 confirmed := public.agenda_transicionar_status(original.id,'confirmado',original.updated_at,'66666666-2222-4222-8222-222222222222',null,'resposta');
 p := public.agenda_previa_serie(original.id,'editar');
 perform public.agenda_editar_serie_protegida(original.id,p,'66666666-3333-4333-8333-333333333333','Somente titulo','pessoal',confirmed.inicio,confirmed.fim,'nota',array[]::uuid[],null);
 if not exists (select 1 from public.agenda_compromissos where id=original.id and status='confirmado' and confirmacao_origem='resposta') then raise exception 'metadata-only series edit invalidated confirmation'; end if;
 select * into original from public.agenda_compromissos where id=original.id;
 p := public.agenda_previa_serie(original.id,'editar');
 begin
   perform public.agenda_editar_serie_protegida(original.id,p,'66666666-4444-4444-8444-444444444444','Conflito QA','pessoal',original.inicio+interval '1 day',original.fim+interval '1 day','nota',array[]::uuid[],null);
   set constraints public.agenda_no_overlap immediate;
   raise exception 'expected series schedule conflict';
 exception when exclusion_violation then null; end;
 if not exists (select 1 from public.agenda_compromissos where id=original.id and inicio=original.inicio and titulo=original.titulo)
   or exists (select 1 from public.agenda_eventos where client_request_id='66666666-4444-4444-8444-444444444444') then
   raise exception 'failed series edit left changes or events';
 end if;
 result := public.agenda_editar_serie_protegida(original.id,p,'77777777-2222-4222-8222-222222222222','Serie alterada','pessoal',original.inicio+interval '2 hours',original.fim+interval '2 hours','nota',array[]::uuid[],null);
 if (result->>'atualizados')::integer <> 1 then raise exception 'wrong series edit count'; end if;
 if not exists (select 1 from public.agenda_compromissos where id=original.id and inicio=original.inicio+interval '2 hours' and not is_exception) then raise exception 'series edit changed identity or exception'; end if;
 if not exists (select 1 from public.agenda_eventos where compromisso_id=original.id and tipo='reagendamento') then raise exception 'series edit missing history'; end if;
 if not exists (select 1 from public.agenda_compromissos where id=original.id and status='agendado' and confirmacao_origem is null) then raise exception 'series reschedule did not invalidate confirmation'; end if;
 if exists (select 1 from public.agenda_compromissos where id in ('aaaaaaaa-4444-4444-8444-444444444444','aaaaaaaa-5555-4555-8555-555555555555') and titulo='Serie alterada') then raise exception 'series edit touched protected events'; end if;
 if public.agenda_editar_serie_protegida(original.id,p,'77777777-2222-4222-8222-222222222222','Serie alterada','pessoal',original.inicio+interval '2 hours',original.fim+interval '2 hours','nota',array[]::uuid[],null) is distinct from result then raise exception 'series edit replay differs'; end if;
end $$;
do $$
declare p jsonb; result jsonb;
begin
 p := public.agenda_previa_serie('aaaaaaaa-3333-4333-8333-333333333333','cancelar');
 if (p->>'afetados')::integer <> 1 or (p->>'preservados')::integer <> 2
    or p->'itens'->0->>'id' <> 'aaaaaaaa-3333-4333-8333-333333333333' then
   raise exception 'series preview did not preserve exception and past: %', p;
 end if;
 update public.agenda_compromissos set titulo = 'Alterada depois da previa' where id='aaaaaaaa-3333-4333-8333-333333333333';
 begin
   perform public.agenda_cancelar_serie_protegida('aaaaaaaa-3333-4333-8333-333333333333',p,'99999999-2222-4222-8222-222222222222');
   raise exception 'expected stale preview rejection';
 exception when sqlstate 'PT409' then if sqlerrm <> 'AGENDA_STALE_PREVIEW' then raise; end if; end;
 p := public.agenda_previa_serie('aaaaaaaa-3333-4333-8333-333333333333','cancelar');
 result := public.agenda_cancelar_serie_protegida('aaaaaaaa-3333-4333-8333-333333333333',p,'99999999-2222-4222-8222-222222222222');
 if (result->>'cancelados')::integer <> 1 then raise exception 'wrong cancelled count'; end if;
 if (select status from public.agenda_compromissos where id='aaaaaaaa-3333-4333-8333-333333333333') <> 'cancelado'
   or (select status from public.agenda_compromissos where id='aaaaaaaa-4444-4444-8444-444444444444') <> 'agendado'
   or (select status from public.agenda_compromissos where id='aaaaaaaa-5555-4555-8555-555555555555') <> 'concluido' then
   raise exception 'series cancellation overwrote protected occurrence';
 end if;
 if public.agenda_cancelar_serie_protegida('aaaaaaaa-3333-4333-8333-333333333333',p,'99999999-2222-4222-8222-222222222222') is distinct from result then
   raise exception 'series cancellation replay differs';
 end if;
end $$;

-- Force a history failure after the appointment update and check atomicity.
create function pg_temp.reject_qa_agenda_history() returns trigger language plpgsql as $$
begin
 if new.client_request_id = '99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa' then
   raise exception using errcode = '22000', message = 'QA_HISTORY_REJECTED';
 end if;
 return new;
end
$$;
create trigger qa_reject_agenda_history before insert on public.agenda_eventos
  for each row execute function pg_temp.reject_qa_agenda_history();

do $$
declare v public.agenda_compromissos%rowtype;
begin
 select * into v from public.agenda_compromissos where id='aaaaaaaa-4444-4444-8444-444444444444';
 begin
   perform public.agenda_reagendar_ocorrencia(v.id,v.updated_at,'99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa',v.inicio+interval '1 day',v.fim+interval '1 day');
   raise exception 'expected history failure';
 exception when data_exception then if sqlerrm <> 'QA_HISTORY_REJECTED' then raise; end if; end;
 if not exists (select 1 from public.agenda_compromissos where id=v.id and inicio=v.inicio and fim=v.fim and updated_at=v.updated_at) then
   raise exception 'history failure did not roll back appointment change';
 end if;
 if exists (select 1 from public.agenda_eventos where client_request_id='99999999-aaaa-4aaa-8aaa-aaaaaaaaaaaa') then
   raise exception 'history failure left a partial event';
 end if;
end $$;
rollback;

begin;
insert into public.agenda_compromissos (id, profissional_id, titulo, tipo, inicio, fim) values
 ('dddddddd-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111111', 'Próprio QA', 'pessoal', now() + interval '8 hours', now() + interval '9 hours'),
 ('eeeeeeee-2222-4222-8222-222222222222', '55555555-5555-4555-8555-555555555555', 'Outro QA', 'pessoal', now() + interval '8 hours', now() + interval '9 hours');
set local role authenticated;
select set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
do $$
declare v public.agenda_compromissos%rowtype;
begin
 select * into strict v from public.agenda_compromissos where id='dddddddd-1111-4111-8111-111111111111';
 if exists (select 1 from public.agenda_compromissos where id='eeeeeeee-2222-4222-8222-222222222222') then
   raise exception 'cross-owner read through authenticated role';
 end if;
 begin
   update public.agenda_compromissos set status='concluido' where id=v.id;
   raise exception 'authenticated direct write was permitted';
 exception when insufficient_privilege then null; end;
 perform public.agenda_transicionar_status(v.id,'cancelado',v.updated_at,gen_random_uuid());
 if (select count(*) from public.agenda_eventos where compromisso_id=v.id) <> 1 then
   raise exception 'protected write did not produce component history';
 end if;
 if has_table_privilege('public.agenda_eventos','INSERT,UPDATE,DELETE')
   or has_function_privilege('public.agenda_atualizar_status(uuid,text)','EXECUTE') then
   raise exception 'authenticated role inherited a bypass privilege';
 end if;
end $$;
reset role;
set local role anon;
do $$
begin
 if has_table_privilege('public.agenda_compromissos','SELECT')
   or has_function_privilege('public.agenda_transicionar_status(uuid,text,timestamptz,uuid,text,text)','EXECUTE') then
   raise exception 'anon role inherited a protected Agenda privilege';
 end if;
end $$;
rollback;
