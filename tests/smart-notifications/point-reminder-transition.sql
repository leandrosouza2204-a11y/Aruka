-- Run only in the verified synthetic stack. Seed before the incremental
-- migration, then run with -v verify=true after applying it locally.
begin;

\if :verify
do $$
declare
  actor constant uuid := '459a766d-149a-4847-a7c8-f862315eeeee';
  history_count integer;
  states text[];
begin
  select count(*) into history_count from public.smart_notifications where professional_id = actor;
  if history_count <> 4 then raise exception 'Point reminder history changed'; end if;

  select array_agg(d.state order by n.event_key) into states
  from private.smart_notification_deliveries d
  join public.smart_notifications n on n.id = d.notification_id
  where d.professional_id = actor;
  if states is distinct from array['accepted', 'pending', 'cancelled', 'cancelled'] then
    raise exception 'Unexpected delivery states: %', states;
  end if;

  select array_agg(state order by event_key) into states
  from private.smart_notification_jobs where professional_id = actor;
  if states is distinct from array['completed', 'pending', 'cancelled', 'cancelled'] then
    raise exception 'Unexpected generation job states: %', states;
  end if;

  if exists (
    select 1 from private.smart_notification_deliveries
    where professional_id = actor and state = 'cancelled'
      and (lease_token is not null or lease_until is not null or finished_at is null)
  ) then raise exception 'Cancelled deliveries retain leases'; end if;

  if exists (
    select 1 from public.smart_notifications
    where professional_id = actor and (read_at is not null or dismissed_at is not null or resolved_at is not null)
  ) then raise exception 'Historical notification state changed'; end if;
end;
$$;
delete from auth.users where id = '459a766d-149a-4847-a7c8-f862315eeeee';
\echo PASS: migration cancelled only outstanding point reminders and retained all history and check-in work
\else
insert into auth.users(id, email) values ('459a766d-149a-4847-a7c8-f862315eeeee', 'qa-scope-transition@example.invalid');
insert into auth.sessions(id, user_id) values ('459a766d-149a-4847-a7c8-f862315eeeef', '459a766d-149a-4847-a7c8-f862315eeeee');
insert into private.smart_push_subscriptions(professional_id, session_id, endpoint, p256dh, auth_secret)
values ('459a766d-149a-4847-a7c8-f862315eeeee', '459a766d-149a-4847-a7c8-f862315eeeef',
  'https://fcm.googleapis.com/wp/qa-scope-transition', 'B' || repeat('A', 86), repeat('A', 22));

with fixtures(event_key, event_type, job_state, delivery_state) as (
  values ('accepted-review', 'workout_review', 'completed', 'accepted'),
    ('pending-checkin', 'checkin_due', 'pending', 'pending'),
    ('pending-review', 'workout_review', 'pending', 'pending'),
    ('processing-assessment', 'physical_assessment', 'processing', 'processing')
), jobs as (
  insert into private.smart_notification_jobs
    (professional_id, event_key, event_type, source_id, source_version, due_at, expires_at, state, lease_token, lease_until)
  select '459a766d-149a-4847-a7c8-f862315eeeee', event_key, event_type, gen_random_uuid(), '1', now(),
    now() + interval '1 hour', job_state, case when job_state = 'processing' then gen_random_uuid() end,
    case when job_state = 'processing' then now() + interval '2 minutes' end from fixtures
  returning professional_id, event_key, event_type
), notices as (
  insert into public.smart_notifications(professional_id, event_key, event_type, category, title, body)
  select professional_id, event_key, event_type, 'alunos', 'Synthetic migration history', '' from jobs
  returning id, professional_id, event_key
)
insert into private.smart_notification_deliveries
  (professional_id, notification_id, subscription_id, channel, state, expires_at, lease_token, lease_until)
select n.professional_id, n.id, s.id, 'WEB_PUSH', f.delivery_state, now() + interval '1 hour',
  case when f.delivery_state = 'processing' then gen_random_uuid() end,
  case when f.delivery_state = 'processing' then now() + interval '2 minutes' end
from notices n join fixtures f using (event_key)
join private.smart_push_subscriptions s on s.professional_id = n.professional_id;
\endif

commit;
