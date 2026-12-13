insert into auth.users values ('00000000-0000-0000-0000-000000000001'), ('00000000-0000-0000-0000-000000000002');
insert into public.smart_notifications (professional_id,event_key,category,event_type,title,body) values
('00000000-0000-0000-0000-000000000001','one','agenda','test','teste',''),
('00000000-0000-0000-0000-000000000002','two','agenda','test','teste','');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false);
do $$ begin
  if (select count(*) from public.smart_notifications) <> 1 then raise exception 'RLS isolation failed'; end if;
  update public.smart_notifications set read_at = now();
  if (select count(*) from public.smart_notifications where read_at is not null) <> 1 then raise exception 'owner update failed'; end if;
  begin
    insert into public.smart_notifications (professional_id,event_key,category,event_type,title,body) values ('00000000-0000-0000-0000-000000000001','forged','agenda','test','x','');
    raise exception 'forged insert succeeded';
  exception when insufficient_privilege then null; end;
  begin
    update public.smart_notifications set professional_id = '00000000-0000-0000-0000-000000000002';
    raise exception 'owner reassignment succeeded';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set role anon;
do $$ begin
  begin perform count(*) from public.smart_notifications; raise exception 'anonymous select succeeded';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
