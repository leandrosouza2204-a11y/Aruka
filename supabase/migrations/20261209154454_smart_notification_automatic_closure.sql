begin;

create function private.smart_closure_candidate(e public.acompanhamento_eventos, p_now timestamptz)
returns boolean language sql stable security invoker set search_path = '' as $$
  select e.tipo = 'acompanhamento_encerrado' and e.motivo = 'vencimento_sem_renovacao'
    and e.metadata->>'origem' = 'automatico_90_dias'
    and e.created_at <= p_now and p_now < e.created_at + interval '7 days'
    and e.event_key = concat('encerramento_automatico:',e.aluno_id,':',to_char(e.vencimento_anterior,'YYYY-MM-DD'))
    and exists (
      select 1 from public.alunos a
      join public.perfis profile on profile.user_id = a.user_id
      left join public.smart_notification_preferences p on p.professional_id = a.user_id
      where a.id = e.aluno_id and a.user_id = e.user_id
        and a.acompanhamento_status = 'encerrado' and a.acompanhamento_motivo = e.motivo
        and a.vencimento = e.vencimento_anterior
        and coalesce(p.financeiro_enabled, true) and profile.status = 'ativo'
        and (profile.role = 'admin' or profile.tipo_acesso = 'admin'
          or (profile.role = 'user' and profile.tipo_acesso in ('beta', 'assinante')))
    )
$$;

create index smart_closure_event_idx on public.acompanhamento_eventos (created_at,id)
where tipo = 'acompanhamento_encerrado' and motivo = 'vencimento_sem_renovacao';

create function private.smart_closure_cycle(p_now timestamptz, p_activated timestamptz, p_limit integer)
returns integer language plpgsql security invoker set search_path = '' as $$
declare inserted integer;
begin
  if p_limit is null or p_limit not between 1 and 500 then raise invalid_parameter_value; end if;
  with candidates as (
    select e.id, e.user_id, e.created_at, concat('closure:',e.id) as event_key
    from public.acompanhamento_eventos e
    join public.alunos a on a.id = e.aluno_id and a.user_id = e.user_id
    where e.tipo = 'acompanhamento_encerrado' and e.motivo = 'vencimento_sem_renovacao'
      and e.created_at >= p_activated and e.created_at > p_now - interval '7 days'
      and private.smart_closure_candidate(e,p_now)
      and not exists (select 1 from private.smart_notification_jobs j
        where j.professional_id = e.user_id and j.event_key = concat('closure:',e.id))
    order by e.created_at,e.id limit p_limit for share of a,e skip locked
  ), completed as (
    insert into private.smart_notification_jobs
      (professional_id,event_key,event_type,source_id,source_version,due_at,expires_at,state,attempts)
    select c.user_id,c.event_key,'automatic_closure',c.id,c.event_key,c.created_at,
      c.created_at + interval '7 days','completed',1 from candidates c
    on conflict (professional_id,event_key) do nothing returning *
  ), notices as (
    insert into public.smart_notifications (professional_id,event_key,category,event_type,title,body,target_path)
    select j.professional_id,j.event_key,'financeiro','automatic_closure','Acompanhamento encerrado',
      'O Aruka registrou um encerramento por vencimento sem renovação. Confira em Financeiro.','/financeiro'
    from completed j on conflict (professional_id,event_key) do nothing returning id,professional_id,event_key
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

revoke all on function private.smart_closure_candidate(public.acompanhamento_eventos,timestamptz),
  private.smart_closure_cycle(timestamptz,timestamptz,integer) from public, anon, authenticated, service_role;

create or replace function private.smart_notifications_cycle(p_limit integer default 100) returns integer
language plpgsql security invoker set search_path = '' as $$
declare activated timestamptz; inserted integer;
begin
  if not pg_try_advisory_xact_lock(38192, 1) then return 0; end if;
  inserted := private.smart_agenda_cycle(p_limit);
  select activated_at into activated from private.smart_notification_runtime;
  inserted := inserted + private.smart_contract_cycle(statement_timestamp(), activated, p_limit);

  inserted := inserted + private.smart_checkin_cycle(statement_timestamp(), p_limit);

  inserted := inserted + private.smart_closure_cycle(statement_timestamp(), activated, p_limit);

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
      union all
      select 1 from public.smart_checkin_schedules c
      cross join lateral private.smart_checkin_candidate(c, p_now) candidate
      where c.id = j.source_id and c.professional_id = j.professional_id and candidate.event_key = j.event_key
      union all
      select 1 from public.acompanhamento_eventos e
      where e.id = j.source_id and e.user_id = j.professional_id and j.event_key = concat('closure:',e.id)
        and private.smart_closure_candidate(e,p_now)
    )
$$;

commit;
