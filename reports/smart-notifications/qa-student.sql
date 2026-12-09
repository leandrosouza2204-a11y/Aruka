insert into auth.users values ('00000000-0000-0000-0000-000000000003');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000003',false);
do $$ begin
  begin insert into public.smart_notification_preferences (professional_id) values ('00000000-0000-0000-0000-000000000003'); raise exception 'student accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  begin insert into public.smart_notifications (professional_id,event_key,category,event_type,title,body,target_path) values ('00000000-0000-0000-0000-000000000001','invalid-path','agenda','test','x','','//evil.test'); raise exception 'invalid link accepted'; exception when check_violation then null; end;
end $$;
