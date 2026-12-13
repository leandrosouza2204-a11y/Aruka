begin;

alter table public.smart_notification_preferences
  add column contract_lead_days integer[] not null default array[7,3,1],
  add column contract_expired_enabled boolean not null default true,
  add constraint smart_contract_lead_days_valid check (
    cardinality(contract_lead_days) <= 3 and coalesce(array_ndims(contract_lead_days),1) = 1
    and array_position(contract_lead_days,null) is null
    and contract_lead_days <@ array[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30]
  ),
  add constraint smart_quiet_hours_valid check (
    quiet_start < time '24:00' and quiet_end < time '24:00'
    and extract(second from quiet_start) = 0 and extract(second from quiet_end) = 0
  );

grant insert (contract_lead_days,contract_expired_enabled), update (contract_lead_days,contract_expired_enabled)
  on public.smart_notification_preferences to authenticated;

create or replace function private.smart_contract_candidate(c public.aluno_contratos, p_now timestamptz)
returns table (event_key text, event_type text, due_at timestamptz, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with timing as (select c.vencimento - (p_now at time zone 'America/Sao_Paulo')::date as days_remaining)
  select concat('contract:', c.id, ':', to_char(c.vencimento, 'YYYYMMDD'), ':', selected.days),
    case when selected.days = -1 then 'contract_expired' else 'contract_due' end,
    ((c.vencimento - selected.days) + time '00:00') at time zone 'America/Sao_Paulo',
    ((c.vencimento + case when selected.days = -1 then 8 else 1 end) + time '00:00') at time zone 'America/Sao_Paulo'
  from timing
  left join public.smart_notification_preferences prefs on prefs.professional_id = c.user_id
  cross join lateral (
    select selected_days.days from (
      select days from unnest(coalesce(prefs.contract_lead_days,array[7,3,1])) as leads(days)
      where timing.days_remaining between 0 and days
      union all
      select -1 where coalesce(prefs.contract_expired_enabled,true) and timing.days_remaining between -7 and -1
    ) as selected_days
    order by selected_days.days limit 1
  ) selected
  where c.status = 'ativo' and exists (
    select 1 from public.alunos a join public.perfis profile on profile.user_id = a.user_id
    left join public.smart_notification_preferences p on p.professional_id = profile.user_id
    where a.id = c.aluno_id and a.user_id = c.user_id and coalesce(p.financeiro_enabled, true)
      and coalesce(a.acompanhamento_status, 'ativo') = 'ativo'
      and profile.status = 'ativo'
      and (profile.role = 'admin' or profile.tipo_acesso = 'admin'
        or (profile.role = 'user' and profile.tipo_acesso in ('beta', 'assinante')))
  )
$$;

create or replace function private.smart_contract_cycle(p_now timestamptz, p_activated timestamptz, p_limit integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted integer;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise invalid_parameter_value; end if;
  with candidates as (
    select c.user_id, c.id, c.vencimento, event.*
    from public.aluno_contratos c
    cross join lateral private.smart_contract_candidate(c, p_now) event
    where c.status = 'ativo'
      and c.vencimento between (p_now at time zone 'America/Sao_Paulo')::date - 7
        and (p_now at time zone 'America/Sao_Paulo')::date + 30
      and (event.event_type <> 'contract_expired' or event.due_at >= p_activated)
      and not exists (select 1 from private.smart_notification_jobs j
        where j.professional_id = c.user_id and j.event_key = event.event_key)
    order by event.due_at, c.id limit p_limit for share of c skip locked
  ), completed as (
    insert into private.smart_notification_jobs
      (professional_id, event_key, event_type, source_id, source_version, due_at, expires_at, state, attempts)
    select c.user_id, c.event_key, c.event_type, c.id, to_char(c.vencimento, 'YYYYMMDD'),
      c.due_at, c.expires_at, 'completed', 1 from candidates c
    on conflict (professional_id, event_key) do nothing returning *
  ), notices as (
    insert into public.smart_notifications (professional_id,event_key,category,event_type,title,body,target_path)
    select j.professional_id, j.event_key, 'financeiro', j.event_type,
      case when j.event_type = 'contract_due' then 'Contrato próximo do vencimento' else 'Prazo do contrato encerrado' end,
      case when j.event_type = 'contract_due' then 'Confira o vencimento do contrato vigente em Financeiro.'
        else 'Confira a situação do contrato e a possibilidade de renovação em Financeiro.' end,
      '/financeiro'
    from completed j
    on conflict (professional_id,event_key) do nothing returning id,professional_id,event_key
  ), queued as (
    insert into private.smart_notification_deliveries
      (professional_id,notification_id,subscription_id,channel,next_attempt_at,expires_at)
    select n.professional_id,n.id,s.id,'WEB_PUSH',p_now,j.expires_at
    from notices n
    join completed j on j.professional_id = n.professional_id and j.event_key = n.event_key
    join public.smart_notification_preferences p on p.professional_id = n.professional_id and p.push_enabled
    join private.smart_push_subscriptions s on s.professional_id = n.professional_id and s.revoked_at is null
    on conflict (notification_id,channel,subscription_id) do nothing
  )
  select count(*) into inserted from notices;
  return inserted;
end;
$$;

commit;
