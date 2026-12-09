begin;

alter table public.smart_notifications drop constraint smart_notifications_target_path_check,
  add constraint smart_notifications_target_path_check check (
    target_path is null or target_path in ('/financeiro', '/alunos') or
    target_path collate "C" ~ '^(/agenda[?]compromisso=|/(financeiro|alunos)[?]alunoId=)[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
  );

create function private.smart_attach_student_link() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare source_id uuid; student_id uuid;
begin
  if not ((new.category = 'financeiro' and new.target_path = '/financeiro')
       or (new.category = 'alunos' and new.target_path = '/alunos')) then return new; end if;

  if split_part(new.event_key, ':', 2) collate "C" !~ '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$' then return new; end if;
  source_id := split_part(new.event_key, ':', 2)::uuid;

  case split_part(new.event_key, ':', 1)
    when 'contract' then
      select c.aluno_id into student_id from public.aluno_contratos c
        where c.id = source_id and c.user_id = new.professional_id;
    when 'closure' then
      select e.aluno_id into student_id from public.acompanhamento_eventos e
        where e.id = source_id and e.user_id = new.professional_id;
    when 'checkin' then
      select s.aluno_id into student_id from public.smart_checkin_schedules s
        where s.id = source_id and s.professional_id = new.professional_id;
    else return new;
  end case;

  if exists (select 1 from public.alunos a where a.id = student_id and a.user_id = new.professional_id) then
    new.target_path := new.target_path || '?alunoId=' || student_id;
  end if;
  return new;
end;
$$;

revoke all on function private.smart_attach_student_link() from public, anon, authenticated, service_role;
create trigger smart_notification_student_link before insert on public.smart_notifications
  for each row when (new.category in ('financeiro','alunos')) execute function private.smart_attach_student_link();

commit;
