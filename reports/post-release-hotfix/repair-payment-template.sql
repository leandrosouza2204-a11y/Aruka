-- PROPOSAL ONLY. Never execute remotely without record-specific authorization.
-- psql variables: owner_id, student_id, contract_id, event_id, payment_id,
-- actor_id, payment_date, payment_method, old_value, new_value, old_count, new_count,
-- expected_payment_count and expected_history_total from a fresh, reviewed dry-run.
-- Exact parameters must be independently reviewed; keep real values outside Git.
\set ON_ERROR_STOP on
begin;
create temporary table hotfix_repair_parameters on commit drop as
select :'owner_id'::uuid owner_id, :'student_id'::uuid student_id,
       :'contract_id'::uuid contract_id, :'event_id'::uuid event_id,
       :'payment_id'::uuid payment_id, :'actor_id'::uuid actor_id,
       :'payment_date'::date payment_date, :'payment_method'::text payment_method, :'old_value'::numeric old_value,
       :'new_value'::numeric new_value, :'old_count'::integer old_count,
       :'new_count'::integer new_count, :'expected_payment_count'::integer expected_payment_count,
       :'expected_history_total'::numeric expected_history_total;
do $$
declare
  cfg record; pay public.pagamentos%rowtype; contract_row public.aluno_contratos%rowtype;
  event_row public.acompanhamento_eventos%rowtype; n integer; already_logged boolean; history_count integer; history_total numeric;
begin
  select * into strict cfg from pg_temp.hotfix_repair_parameters;
  if cfg.new_value <= 0 or cfg.old_value <= cfg.new_value or cfg.new_count <= 1 or cfg.old_count <> 1 then raise exception 'INVALID_REPAIR_PARAMETERS'; end if;
  -- Payments reference this student with a foreign key. Locking the parent also
  -- serializes new inserts while the existing payment rows and totals are checked.
  perform 1 from public.alunos where id=cfg.student_id and user_id=cfg.owner_id for update;
  if not found then raise exception 'STUDENT_NOT_FOUND'; end if;
  perform id from public.pagamentos where user_id=cfg.owner_id and aluno_id=cfg.student_id order by id for update;
  select * into pay from public.pagamentos where id=cfg.payment_id and user_id=cfg.owner_id and aluno_id=cfg.student_id for update;
  if not found then raise exception 'PAYMENT_NOT_FOUND'; end if;
  select * into contract_row from public.aluno_contratos where id=cfg.contract_id and user_id=cfg.owner_id and aluno_id=cfg.student_id for update;
  if not found then raise exception 'CONTRACT_NOT_FOUND'; end if;
  select * into event_row from public.acompanhamento_eventos where id=cfg.event_id and user_id=cfg.owner_id and aluno_id=cfg.student_id for update;
  if not found then raise exception 'EVENT_NOT_FOUND'; end if;
  if pay.data_pagamento is distinct from cfg.payment_date or pay.forma_pagamento is distinct from cfg.payment_method or pay.tipo_movimento <> 'renovacao_plano' or pay.parcela <> '1'
     or pay.vencimento_novo is distinct from contract_row.vencimento or contract_row.valor <> cfg.old_value
     or event_row.tipo <> 'plano_renovado' or event_row.vencimento_novo is distinct from pay.vencimento_novo
     or event_row.vencimento_anterior is distinct from pay.vencimento_anterior
     or event_row.ocorrido_em < cfg.payment_date::timestamp - interval '1 day'
     or event_row.ocorrido_em >= cfg.payment_date::timestamp + interval '2 days'
     or (nullif(event_row.metadata->>'pagamento_id','') is not null and event_row.metadata->>'pagamento_id' <> pay.id::text)
     or (nullif(event_row.metadata->>'new_contract_id','') is not null and event_row.metadata->>'new_contract_id' <> contract_row.id::text)
     or event_row.metadata->>'total_parcelas' is distinct from cfg.new_count::text then raise exception 'REPAIR_PRECONDITIONS_FAILED'; end if;
  select exists(select 1 from public.admin_logs where acao='hotfix_pagamento_parcelado' and entidade='pagamentos' and entidade_id=pay.id and target_user_id=cfg.owner_id and dados_anteriores->>'valor'=cfg.old_value::text and dados_novos->>'valor'=cfg.new_value::text) into already_logged;
  select count(*),coalesce(sum(valor),0) into history_count,history_total from public.pagamentos where user_id=cfg.owner_id and aluno_id=cfg.student_id;
  if history_count<>cfg.expected_payment_count or history_total <> cfg.expected_history_total - (case when already_logged then cfg.old_value-cfg.new_value else 0 end) then raise exception 'PAYMENT_HISTORY_CHANGED'; end if;
  if pay.valor=cfg.new_value and pay.total_parcelas=cfg.new_count and already_logged then raise notice 'ALREADY_APPLIED'; return; end if;
  if pay.valor<>cfg.old_value or pay.total_parcelas<>cfg.old_count or already_logged then raise exception 'PAYMENT_STATE_CHANGED'; end if;
  update public.pagamentos set valor=cfg.new_value,total_parcelas=cfg.new_count where id=pay.id and user_id=cfg.owner_id;
  get diagnostics n = row_count;
  if n<>1 then raise exception 'UNEXPECTED_AFFECTED_ROWS'; end if;
  insert into public.admin_logs (admin_user_id,target_user_id,acao,entidade,entidade_id,dados_anteriores,dados_novos)
  values (cfg.actor_id,cfg.owner_id,'hotfix_pagamento_parcelado','pagamentos',pay.id,
          jsonb_build_object('valor',cfg.old_value::text,'total_parcelas',cfg.old_count),
          jsonb_build_object('valor',cfg.new_value::text,'total_parcelas',cfg.new_count));
  raise notice 'REPAIR_APPLIED_ONE_PAYMENT';
end $$;
commit;
