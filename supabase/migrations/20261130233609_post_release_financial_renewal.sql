-- Keep the legacy function for its established contract and authorization checks.
-- The new endpoint requires an explicit payment mode and serializes retries by student.
create or replace function public.renovar_aluno_contrato_v2(
  p_aluno_id uuid, p_novo_plano_id uuid, p_novo_inicio date,
  p_novo_vencimento date, p_novo_valor numeric, p_modo_pagamento text,
  p_valor_recebido numeric, p_forma_pagamento text, p_observacao text,
  p_event_key text
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := auth.uid();
  v_plan public.planos%rowtype;
  v_event public.acompanhamento_eventos%rowtype;
  v_result jsonb;
  v_payment uuid;
  v_count integer;
  v_first numeric;
  v_signature jsonb;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if nullif(trim(p_event_key), '') is null then raise exception 'EVENT_KEY_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text || ':' || p_event_key, 0));
  perform 1 from public.alunos where id = p_aluno_id and user_id = v_user for update;
  if not found then raise exception 'ALUNO_NOT_FOUND'; end if;
  select * into v_plan from public.planos where id = p_novo_plano_id and user_id = v_user;
  if not found then raise exception 'PLANO_NOT_FOUND'; end if;
  if p_novo_valor is null or p_novo_valor < 0 or p_novo_valor <> round(p_novo_valor, 2) then raise exception 'INVALID_CONTRACT_VALUE'; end if;
  v_count := case when v_plan.permite_parcelamento then greatest(v_plan.quantidade_parcelas, 2) else 1 end;
  v_first := case when v_count > 1 then coalesce(nullif(v_plan.valor_parcela, 0), round(p_novo_valor / v_count, 2)) else p_novo_valor end;
  if p_modo_pagamento not in ('nenhum', 'primeira', 'integral') or p_modo_pagamento is null then raise exception 'INVALID_PAYMENT_MODE'; end if;
  if p_valor_recebido is null or p_valor_recebido <> round(p_valor_recebido, 2) then raise exception 'INVALID_PAYMENT_VALUE'; end if;
  if (p_modo_pagamento = 'nenhum' and p_valor_recebido <> 0)
     or (p_modo_pagamento = 'integral' and (p_valor_recebido <> p_novo_valor or p_valor_recebido <= 0))
     or (p_modo_pagamento = 'primeira' and (v_count <= 1 or v_first <= 0 or v_first >= p_novo_valor or p_valor_recebido <> v_first)) then
    raise exception 'INVALID_PAYMENT_VALUE';
  end if;
  v_signature := jsonb_build_object('aluno',p_aluno_id,'plano',p_novo_plano_id,'inicio',p_novo_inicio,'vencimento',p_novo_vencimento,'valor',p_novo_valor,'modo',p_modo_pagamento,'recebido',p_valor_recebido,'forma',p_forma_pagamento,'observacao',p_observacao);
  select * into v_event from public.acompanhamento_eventos where user_id=v_user and event_key=p_event_key;
  if found then
    if v_event.tipo <> 'plano_renovado' or v_event.aluno_id <> p_aluno_id or v_event.metadata->'hotfix_request' is distinct from v_signature then raise exception 'IDEMPOTENCY_KEY_CONFLICT'; end if;
    return jsonb_build_object('ok',true,'aluno_id',p_aluno_id,'previous_contract_id',v_event.metadata->'previous_contract_id','new_contract_id',v_event.metadata->'new_contract_id','payment_id',v_event.metadata->'pagamento_id','replayed',true);
  end if;
  v_result := public.renovar_aluno_contrato(p_aluno_id,p_novo_plano_id,p_novo_inicio,p_novo_vencimento,p_novo_valor,false,p_forma_pagamento,p_observacao,p_event_key);
  if p_modo_pagamento <> 'nenhum' then
    insert into public.pagamentos (user_id,aluno_id,plano,data_pagamento,valor,forma_pagamento,parcela,total_parcelas,tipo_movimento,vencimento_parcela,vencimento_anterior,vencimento_novo,observacao,observacoes)
    select v_user,p_aluno_id,v_plan.nome,current_date,p_valor_recebido,coalesce(nullif(trim(p_forma_pagamento),''),'Pix'),'1',case when p_modo_pagamento='primeira' then v_count else 1 end,'renovacao_plano',case when p_modo_pagamento='primeira' then p_novo_inicio else null end,e.vencimento_anterior,p_novo_vencimento,coalesce(p_observacao,''),coalesce(p_observacao,'')
    from public.acompanhamento_eventos e where e.user_id=v_user and e.event_key=p_event_key
    returning id into v_payment;
    update public.alunos set pagamento_recebido=true,data_pagamento=current_date where id=p_aluno_id and user_id=v_user;
  end if;
  update public.acompanhamento_eventos set metadata=metadata || jsonb_build_object('pagamento_id',v_payment,'hotfix_request',v_signature)
  where user_id=v_user and event_key=p_event_key;
  return v_result || jsonb_build_object('payment_id',v_payment,'replayed',false);
end;
$$;
revoke all on function public.renovar_aluno_contrato_v2(uuid,uuid,date,date,numeric,text,numeric,text,text,text) from public, anon;
grant execute on function public.renovar_aluno_contrato_v2(uuid,uuid,date,date,numeric,text,numeric,text,text,text) to authenticated, service_role;

-- Old clients cannot express an installment payment. Fail closed for those plans;
-- cash plans and renewals without immediate payment remain compatible.
do $$
declare v_sql text;
begin
  select pg_get_functiondef('public.renovar_aluno_contrato(uuid,uuid,date,date,numeric,boolean,text,text,text)'::regprocedure) into v_sql;
  if position('LEGACY_INSTALLMENT_PAYMENT_UNSUPPORTED' in v_sql) = 0 then
    if position('if p_novo_inicio is null or p_novo_inicio > current_date' in v_sql) = 0 then raise exception 'LEGACY_RENEWAL_GUARD_INSERTION_POINT_MISSING'; end if;
    v_sql := replace(v_sql, 'if p_novo_inicio is null or p_novo_inicio > current_date',
      'if coalesce(p_registrar_pagamento, false) and v_plano.permite_parcelamento then raise exception ''LEGACY_INSTALLMENT_PAYMENT_UNSUPPORTED''; end if; if p_novo_inicio is null or p_novo_inicio > current_date');
    execute v_sql;
  end if;
end $$;
