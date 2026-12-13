begin;

-- Serialize the scope change with the notification scheduler.
select pg_advisory_xact_lock(38192, 1);

alter table private.smart_notification_runtime
  add column point_reminders_enabled boolean not null default false;

-- This candidate is shared by notice generation and Web Push eligibility.
create or replace function private.smart_monitoring_candidate(s public.smart_monitoring_schedules, p_now timestamptz)
returns table (event_key text, due_at timestamptz, expires_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select concat('monitoring:', s.id, ':', s.version),
    (s.scheduled_on + time '09:00') at time zone 'America/Sao_Paulo',
    (s.scheduled_on + 1)::timestamp at time zone 'America/Sao_Paulo'
  from public.alunos a
  join public.perfis actor on actor.user_id = a.user_id and actor.status = 'ativo'
    and (actor.role = 'admin' or actor.tipo_acesso = 'admin' or (actor.role = 'user' and actor.tipo_acesso in ('beta', 'assinante')))
  left join public.smart_notification_preferences p on p.professional_id = actor.user_id
  where coalesce((select r.point_reminders_enabled from private.smart_notification_runtime r where r.singleton), false)
    and a.id = s.aluno_id and a.user_id = s.professional_id
    and coalesce(a.acompanhamento_status, 'ativo') = 'ativo' and coalesce(p.alunos_enabled, true)
    and (p_now at time zone 'America/Sao_Paulo')::date = s.scheduled_on
    and (p_now at time zone 'America/Sao_Paulo')::time >= time '09:00'
$$;

-- Cancel outstanding work for the paused types while keeping notices and terminal deliveries intact.
update private.smart_notification_jobs
set state = 'cancelled', lease_token = null, lease_until = null
where event_type in ('workout_review', 'physical_assessment')
  and state in ('pending', 'processing');

update private.smart_notification_deliveries d
set state = 'cancelled', lease_token = null, lease_until = null, finished_at = statement_timestamp()
from public.smart_notifications n
where n.id = d.notification_id
  and n.event_type in ('workout_review', 'physical_assessment')
  and d.state in ('pending', 'processing');

commit;
