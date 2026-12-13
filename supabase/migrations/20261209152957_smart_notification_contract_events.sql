begin;

alter table public.smart_notifications drop constraint smart_notifications_target_path_check,
  add constraint smart_notifications_target_path_check check (
    target_path is null or target_path = '/financeiro'
    or target_path ~ '^/agenda[?]compromisso=[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  );

create index smart_contract_due_idx on public.aluno_contratos (vencimento, id)
  where status = 'ativo' and vencimento is not null;

create function private.smart_contract_candidate(c public.aluno_contratos, p_now timestamptz)
returns table (event_key text, event_type text, due_at timestamptz, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  with timing as (select c.vencimento - (p_now at time zone 'America/Sao_Paulo')::date as days_remaining)
  select concat('contract:', c.id, ':', to_char(c.vencimento, 'YYYYMMDD'), ':', selected.days),
    case when selected.days = -1 then 'contract_expired' else 'contract_due' end,
    ((c.vencimento - selected.days) + time '00:00') at time zone 'America/Sao_Paulo',
    ((c.vencimento + case when selected.days = -1 then 8 else 1 end) + time '00:00') at time zone 'America/Sao_Paulo'
  from timing
  cross join lateral (
    select v.days from (values (7), (3), (1), (-1)) v(days)
    where (timing.days_remaining between 0 and v.days)
       or (v.days = -1 and timing.days_remaining between -7 and -1)
    order by v.days limit 1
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

create function private.smart_contract_cycle(p_now timestamptz, p_activated timestamptz, p_limit integer)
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
        and (p_now at time zone 'America/Sao_Paulo')::date + 7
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

create function private.smart_notifications_cycle(p_limit integer default 100) returns integer
language plpgsql security invoker set search_path = '' as $$
declare activated timestamptz; inserted integer;
begin
  if not pg_try_advisory_xact_lock(38192, 1) then return 0; end if;
  inserted := private.smart_agenda_cycle(p_limit);
  select activated_at into activated from private.smart_notification_runtime;
  inserted := inserted + private.smart_contract_cycle(statement_timestamp(), activated, p_limit);

  delete from public.smart_notifications n where n.id in (
    select old.id from public.smart_notifications old where old.created_at < now() - interval '90 days'
    order by old.created_at limit p_limit
  );
  delete from private.smart_notification_jobs j where j.id in (
    select old.id from private.smart_notification_jobs old
    where old.created_at < now() - interval '90 days' and old.expires_at < now()
    order by old.created_at limit p_limit
  );
  return inserted;
end;
$$;

create index smart_notifications_retention_idx on public.smart_notifications (created_at);
create index smart_jobs_retention_idx on private.smart_notification_jobs (created_at);

revoke all on function private.smart_contract_candidate(public.aluno_contratos,timestamptz),
  private.smart_contract_cycle(timestamptz,timestamptz,integer), private.smart_notifications_cycle(integer)
  from public, anon, authenticated, service_role;

create or replace function private.smart_push_ready(p_delivery private.smart_notification_deliveries, p_now timestamptz)
returns timestamptz language sql stable security invoker set search_path = '' as $$
  select case
    when p.quiet_start = p.quiet_end then p_now
    when p.quiet_start < p.quiet_end and local_clock::time >= p.quiet_start and local_clock::time < p.quiet_end
      then (local_clock::date + p.quiet_end) at time zone 'America/Sao_Paulo'
    when p.quiet_start > p.quiet_end and local_clock::time >= p.quiet_start
      then (local_clock::date + 1 + p.quiet_end) at time zone 'America/Sao_Paulo'
    when p.quiet_start > p.quiet_end and local_clock::time < p.quiet_end
      then (local_clock::date + p.quiet_end) at time zone 'America/Sao_Paulo'
    else p_now
  end
  from private.smart_push_subscriptions s
  join auth.sessions session on session.id = s.session_id and session.user_id = s.professional_id
  join public.smart_notification_preferences p on p.professional_id = s.professional_id and p.push_enabled
  join public.smart_notifications n on n.id = p_delivery.notification_id and n.professional_id = s.professional_id
  join private.smart_notification_jobs j on j.professional_id = n.professional_id and j.event_key = n.event_key
  cross join lateral (select p_now at time zone 'America/Sao_Paulo' as local_clock) clock
  where s.id = p_delivery.subscription_id and s.professional_id = p_delivery.professional_id
    and s.revoked_at is null and (session.not_after is null or session.not_after > p_now)
    and n.dismissed_at is null and p_delivery.expires_at > p_now and j.expires_at > p_now
    and exists (
      select 1 from public.agenda_compromissos a
      cross join lateral private.smart_agenda_candidates(a, p_now, j.created_at - interval '7 days') candidate
      where a.id = j.source_id and a.profissional_id = j.professional_id and candidate.event_key = j.event_key
      union all
      select 1 from public.aluno_contratos c
      cross join lateral private.smart_contract_candidate(c, p_now) candidate
      where c.id = j.source_id and c.user_id = j.professional_id and candidate.event_key = j.event_key
    )
$$;

commit;
