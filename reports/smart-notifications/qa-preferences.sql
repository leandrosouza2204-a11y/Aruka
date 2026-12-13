set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
insert into public.smart_notification_preferences (professional_id) values ('00000000-0000-0000-0000-000000000001');
do $$ begin
  begin update public.smart_notification_preferences set updated_at = '2000-01-01'; raise exception 'timestamp forged'; exception when insufficient_privilege then null; end;
  begin update public.smart_notification_preferences set rules = '{"malicious":true}'::jsonb; raise exception 'unknown rule accepted'; exception when check_violation then null; end;
  update public.smart_notification_preferences set agenda_enabled = false;
  if (select updated_at < now() - interval '1 minute' from public.smart_notification_preferences) then raise exception 'timestamp not updated'; end if;
  update public.smart_notifications set read_at = '2000-01-01' where event_key = 'one';
  if (select read_at < now() - interval '1 minute' from public.smart_notifications where event_key = 'one') then raise exception 'read timestamp forged'; end if;
end $$;
reset role;
