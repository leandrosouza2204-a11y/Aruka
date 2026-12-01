-- PROPOSAL ONLY. Never execute remotely without record-specific authorization.
-- psql variables: owner_id, student_id, contract_id, event_id, payment_id,
-- executor_login, approval_ref, operation_id, action (apply or recover),
-- recovery_approval_ref (empty for apply), payment_date, payment_method,
-- old_value, new_value, old_count, new_count, expected_payment_count and
-- expected_history_total from the reviewed pre-repair dry-run.
-- Exact parameters must be independently reviewed; keep real values outside Git.
\set ON_ERROR_STOP on
begin;
set local time zone 'UTC';
create temporary table hotfix_repair_parameters on commit drop as
select :'owner_id'::uuid owner_id, :'student_id'::uuid student_id,
       :'contract_id'::uuid contract_id, :'event_id'::uuid event_id,
       :'payment_id'::uuid payment_id, :'executor_login'::name executor_login,
       :'operation_id'::uuid operation_id, :'action'::text action,
       nullif(btrim(:'approval_ref'),'') approval_ref,
       nullif(btrim(:'recovery_approval_ref'),'') recovery_approval_ref,
       :'payment_date'::date payment_date, :'payment_method'::text payment_method, :'old_value'::numeric old_value,
       :'new_value'::numeric new_value, :'old_count'::integer old_count,
       :'new_count'::integer new_count, :'expected_payment_count'::integer expected_payment_count,
       :'expected_history_total'::numeric expected_history_total;
do $$
declare
  cfg record; pay public.pagamentos%rowtype; contract_row public.aluno_contratos%rowtype;
  event_row public.acompanhamento_eventos%rowtype;
  applied public.admin_logs%rowtype; recovered public.admin_logs%rowtype;
  n integer; history_count integer; history_total numeric; other_payments_hash text;
  before_state jsonb; after_state jsonb; audit_context jsonb; action_name text;
begin
  select * into strict cfg from pg_temp.hotfix_repair_parameters;
  if session_user <> cfg.executor_login or current_user <> session_user then
    raise exception 'REPAIR_EXECUTOR_MISMATCH';
  end if;
  if cfg.action not in ('apply','recover') or cfg.approval_ref is null
     or (cfg.action='recover' and (cfg.recovery_approval_ref is null or cfg.recovery_approval_ref=cfg.approval_ref)) then
    raise exception 'REPAIR_APPROVAL_REFERENCE_REQUIRED';
  end if;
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
  select * into applied from public.admin_logs
  where acao='hotfix_pagamento_parcelado' and entidade='pagamentos' and entidade_id=pay.id and target_user_id=cfg.owner_id;
  if applied.id is not null and (select count(*) from public.admin_logs
    where acao='hotfix_pagamento_parcelado' and entidade='pagamentos' and entidade_id=pay.id and target_user_id=cfg.owner_id) <> 1 then
    raise exception 'REPAIR_AUDIT_MISMATCH';
  end if;
  select * into recovered from public.admin_logs
  where acao='hotfix_pagamento_parcelado_revertido' and entidade='pagamentos' and entidade_id=pay.id and target_user_id=cfg.owner_id;
  select count(*),coalesce(sum(valor),0),
         md5(coalesce(jsonb_agg(to_jsonb(p) order by p.id) filter (where p.id<>pay.id),'[]'::jsonb)::text)
    into history_count,history_total,other_payments_hash
  from public.pagamentos p where user_id=cfg.owner_id and aluno_id=cfg.student_id;
  audit_context := jsonb_build_object('operation_id',cfg.operation_id,'approval_ref',cfg.approval_ref,
    'executor_login',session_user,'contract_id',cfg.contract_id,'event_id',cfg.event_id,
    'other_payments_hash',other_payments_hash,
    'payment_context_hash',md5((to_jsonb(pay)-'valor'-'total_parcelas'-'updated_at')::text));
  before_state := jsonb_build_object('valor',cfg.old_value,'total_parcelas',cfg.old_count);
  after_state := jsonb_build_object('valor',cfg.new_value,'total_parcelas',cfg.new_count);
  if history_count<>cfg.expected_payment_count or history_total <> cfg.expected_history_total -
       (case when applied.id is not null and recovered.id is null then cfg.old_value-cfg.new_value else 0 end) then
    raise exception 'PAYMENT_HISTORY_CHANGED';
  end if;
  if applied.id is not null and (applied.dados_anteriores is distinct from before_state or
     not coalesce(applied.dados_novos @> (after_state || (audit_context-'executor_login')),false)) then
    raise exception 'REPAIR_AUDIT_MISMATCH';
  end if;
  if cfg.action='recover' then
    if applied.id is null then raise exception 'REPAIR_AUDIT_NOT_FOUND'; end if;
    audit_context := audit_context || jsonb_build_object('repair_log_id',applied.id,'recovery_approval_ref',cfg.recovery_approval_ref);
    if recovered.id is not null then
      if pay.valor=cfg.old_value and pay.total_parcelas=cfg.old_count and
         recovered.dados_novos @> (before_state || (audit_context-'executor_login')) then
        raise notice 'ALREADY_RECOVERED'; return;
      end if;
      raise exception 'RECOVERY_AUDIT_MISMATCH';
    end if;
    if pay.valor<>cfg.new_value or pay.total_parcelas<>cfg.new_count then raise exception 'PAYMENT_STATE_CHANGED'; end if;
    action_name := 'hotfix_pagamento_parcelado_revertido';
    update public.pagamentos set valor=cfg.old_value,total_parcelas=cfg.old_count where id=pay.id and user_id=cfg.owner_id;
  else
    if recovered.id is not null then raise exception 'REPAIR_PREVIOUSLY_RECOVERED'; end if;
    if pay.valor=cfg.new_value and pay.total_parcelas=cfg.new_count and applied.id is not null then
      raise notice 'ALREADY_APPLIED'; return;
    end if;
    if pay.valor<>cfg.old_value or pay.total_parcelas<>cfg.old_count or applied.id is not null then raise exception 'PAYMENT_STATE_CHANGED'; end if;
    action_name := 'hotfix_pagamento_parcelado';
    update public.pagamentos set valor=cfg.new_value,total_parcelas=cfg.new_count where id=pay.id and user_id=cfg.owner_id;
  end if;
  get diagnostics n = row_count;
  if n<>1 then raise exception 'UNEXPECTED_AFFECTED_ROWS'; end if;
  insert into public.admin_logs (target_user_id,acao,entidade,entidade_id,dados_anteriores,dados_novos)
  values (cfg.owner_id,action_name,'pagamentos',pay.id,
          case when cfg.action='recover' then after_state else before_state end,
          (case when cfg.action='recover' then before_state else after_state end) || audit_context);
  raise notice '%', case when cfg.action='recover' then 'REPAIR_RECOVERED_ONE_PAYMENT' else 'REPAIR_APPLIED_ONE_PAYMENT' end;
end $$;
commit;
