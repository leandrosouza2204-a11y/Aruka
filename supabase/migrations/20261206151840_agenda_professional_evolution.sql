-- Foundation only: the protected mutation RPCs and their verification must be
-- completed before this migration is eligible for release.
begin;

-- now() is fixed for a transaction, so it cannot serve as a row version
-- across multiple updates in the same transaction. Preserve monotonicity even
-- when clock precision or clock adjustments produce an equal/earlier instant.
create or replace function private.agenda_touch_updated_at()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

alter table public.agenda_compromissos
  drop constraint agenda_compromissos_status_check,
  add constraint agenda_compromissos_status_check
    check (status in ('agendado', 'confirmado', 'concluido', 'falta', 'cancelado')),
  add column confirmacao_origem text,
  add column confirmacao_autor uuid,
  add column confirmacao_em timestamptz,
  add constraint agenda_compromissos_confirmacao_check check (
    (status = 'confirmado' and confirmacao_origem is not null
      and length(btrim(confirmacao_origem)) > 0 and confirmacao_autor is not null and confirmacao_em is not null)
    or (status <> 'confirmado' and confirmacao_origem is null
      and confirmacao_autor is null and confirmacao_em is null)
  );

create table public.agenda_eventos (
  id uuid primary key default gen_random_uuid(),
  compromisso_id uuid not null,
  profissional_id uuid not null,
  autor_id uuid not null,
  tipo text not null check (tipo in ('status', 'correcao', 'reagendamento')),
  ocorrido_em timestamptz not null default now(),
  status_anterior text,
  status_novo text,
  confirmacao_origem_anterior text,
  confirmacao_autor_anterior uuid,
  confirmacao_em_anterior timestamptz,
  confirmacao_origem_nova text,
  confirmacao_autor_nova uuid,
  confirmacao_em_nova timestamptz,
  inicio_anterior timestamptz,
  fim_anterior timestamptz,
  inicio_novo timestamptz,
  fim_novo timestamptz,
  motivo text,
  client_request_id uuid not null,
  constraint agenda_eventos_compromisso_owner_fkey
    foreign key (compromisso_id, profissional_id)
    references public.agenda_compromissos(id, profissional_id) on delete cascade,
  constraint agenda_eventos_request_unique unique (profissional_id, client_request_id, compromisso_id, tipo)
);

create index agenda_eventos_compromisso_ocorrido_idx
  on public.agenda_eventos (profissional_id, compromisso_id, ocorrido_em, id);
create index agenda_eventos_profissional_ocorrido_idx
  on public.agenda_eventos (profissional_id, ocorrido_em, id);

alter table public.agenda_eventos enable row level security;
create policy "Profissionais consultam eventos da propria agenda"
  on public.agenda_eventos for select to authenticated
  using (profissional_id = (select auth.uid()));
revoke all on public.agenda_eventos from public, anon, authenticated;
grant select on public.agenda_eventos to authenticated;

-- Explicit lifecycle entry point. Direct table writes and legacy RPCs are not
-- yet locked down; this migration remains incomplete until all mutation paths
-- are replaced and verified together.
create or replace function public.agenda_transicionar_status(
  p_compromisso_id uuid,
  p_novo_status text,
  p_versao timestamptz,
  p_request_id uuid,
  p_motivo text default null,
  p_origem_confirmacao text default null
) returns public.agenda_compromissos
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old public.agenda_compromissos%rowtype;
  v_result public.agenda_compromissos%rowtype;
  v_event public.agenda_eventos%rowtype;
  v_correction boolean;
begin
  if v_actor is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if p_request_id is null or p_versao is null or p_novo_status is null then
    raise exception using errcode = '22023', message = 'AGENDA_INVALID_REQUEST';
  end if;
  select * into v_old from public.agenda_compromissos
    where id = p_compromisso_id and profissional_id = v_actor for update;
  if not found then raise exception using errcode = 'P0002', message = 'AGENDA_COMMITMENT_NOT_FOUND'; end if;
  select * into v_event from public.agenda_eventos
    where profissional_id = v_actor and compromisso_id = p_compromisso_id
      and client_request_id = p_request_id and tipo in ('status', 'correcao');
  if found then
    if v_event.status_novo is distinct from p_novo_status
      or v_event.motivo is distinct from nullif(btrim(p_motivo), '')
      or (p_novo_status = 'confirmado' and v_event.confirmacao_origem_nova is distinct from nullif(btrim(p_origem_confirmacao), '')) then
      raise exception using errcode = '22023', message = 'AGENDA_REQUEST_ID_REUSED';
    end if;
    return v_old;
  end if;
  if v_old.updated_at is distinct from p_versao then
    raise exception using errcode = '40001', message = 'AGENDA_STALE_VERSION';
  end if;
  v_correction := v_old.status in ('concluido', 'falta', 'cancelado');
  if v_correction then
    if p_novo_status <> 'agendado' or nullif(btrim(p_motivo), '') is null then
      raise exception using errcode = '22023', message = 'AGENDA_CORRECTION_REQUIRED';
    end if;
  elsif not (v_old.status = 'agendado' and p_novo_status in ('confirmado', 'concluido', 'falta', 'cancelado')
      or v_old.status = 'confirmado' and p_novo_status in ('agendado', 'concluido', 'falta', 'cancelado')) then
    raise exception using errcode = '22023', message = 'AGENDA_INVALID_TRANSITION';
  end if;
  if p_novo_status = 'confirmado' and (v_old.fim <= now() or nullif(btrim(p_origem_confirmacao), '') is null) then
    raise exception using errcode = '22023', message = 'AGENDA_CONFIRMATION_NOT_ELIGIBLE';
  end if;
  if p_novo_status = 'concluido' and now() < v_old.inicio then
    raise exception using errcode = '22023', message = 'AGENDA_NOT_STARTED';
  end if;
  if p_novo_status = 'falta' and now() < v_old.fim then
    raise exception using errcode = '22023', message = 'AGENDA_NOT_FINISHED';
  end if;
  update public.agenda_compromissos set
    status = p_novo_status,
    confirmacao_origem = case when p_novo_status = 'confirmado' then btrim(p_origem_confirmacao) else null end,
    confirmacao_autor = case when p_novo_status = 'confirmado' then v_actor else null end,
    confirmacao_em = case when p_novo_status = 'confirmado' then now() else null end
    where id = p_compromisso_id and profissional_id = v_actor returning * into v_result;
  insert into public.agenda_eventos (
    compromisso_id, profissional_id, autor_id, tipo, status_anterior, status_novo,
    confirmacao_origem_anterior, confirmacao_autor_anterior, confirmacao_em_anterior,
    confirmacao_origem_nova, confirmacao_autor_nova, confirmacao_em_nova,
    inicio_anterior, fim_anterior, inicio_novo, fim_novo, motivo, client_request_id
  ) values (
    v_old.id, v_actor, v_actor, case when v_correction then 'correcao' else 'status' end,
    v_old.status, v_result.status,
    v_old.confirmacao_origem, v_old.confirmacao_autor, v_old.confirmacao_em,
    v_result.confirmacao_origem, v_result.confirmacao_autor, v_result.confirmacao_em,
    v_old.inicio, v_old.fim, v_result.inicio, v_result.fim,
    nullif(btrim(p_motivo), ''), p_request_id
  );
  return v_result;
end;
$$;
revoke all on function public.agenda_transicionar_status(uuid, text, timestamptz, uuid, text, text) from public, anon;
grant execute on function public.agenda_transicionar_status(uuid, text, timestamptz, uuid, text, text) to authenticated;

-- One occurrence retains its identity. The legacy write paths must still be
-- removed or replaced before this draft can be deployed.
create or replace function public.agenda_reagendar_ocorrencia(
  p_compromisso_id uuid, p_versao timestamptz, p_request_id uuid,
  p_inicio timestamptz, p_fim timestamptz, p_motivo text default null
) returns public.agenda_compromissos
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old public.agenda_compromissos%rowtype;
  v_new public.agenda_compromissos%rowtype;
  v_event public.agenda_eventos%rowtype;
begin
  if v_actor is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if p_request_id is null or p_versao is null or p_inicio is null or p_fim is null
    or p_fim <= p_inicio or p_fim > p_inicio + interval '24 hours' then
    raise exception using errcode = '22023', message = 'AGENDA_INVALID_REQUEST';
  end if;
  select * into v_old from public.agenda_compromissos
    where id = p_compromisso_id and profissional_id = v_actor for update;
  if not found then raise exception using errcode = 'P0002', message = 'AGENDA_COMMITMENT_NOT_FOUND'; end if;
  select * into v_event from public.agenda_eventos
    where profissional_id = v_actor and compromisso_id = p_compromisso_id
      and client_request_id = p_request_id and tipo = 'reagendamento';
  if found then
    if v_event.inicio_novo is distinct from p_inicio or v_event.fim_novo is distinct from p_fim
      or v_event.motivo is distinct from nullif(btrim(p_motivo), '') then
      raise exception using errcode = '22023', message = 'AGENDA_REQUEST_ID_REUSED';
    end if;
    return v_old;
  end if;
  if v_old.updated_at is distinct from p_versao then
    raise exception using errcode = '40001', message = 'AGENDA_STALE_VERSION';
  end if;
  if v_old.status not in ('agendado', 'confirmado') then
    raise exception using errcode = '22023', message = 'AGENDA_FINAL_STATE';
  end if;
  if v_old.inicio = p_inicio and v_old.fim = p_fim then
    raise exception using errcode = '22023', message = 'AGENDA_NO_SCHEDULE_CHANGE';
  end if;
  update public.agenda_compromissos set
    inicio = p_inicio, fim = p_fim,
    status = case when status = 'confirmado' then 'agendado' else status end,
    confirmacao_origem = null, confirmacao_autor = null, confirmacao_em = null,
    is_exception = (serie_id is not null)
  where id = p_compromisso_id and profissional_id = v_actor returning * into v_new;
  insert into public.agenda_eventos (
    compromisso_id, profissional_id, autor_id, tipo, status_anterior, status_novo,
    confirmacao_origem_anterior, confirmacao_autor_anterior, confirmacao_em_anterior,
    inicio_anterior, fim_anterior, inicio_novo, fim_novo, motivo, client_request_id
  ) values (
    v_old.id, v_actor, v_actor, 'reagendamento', v_old.status, v_new.status,
    v_old.confirmacao_origem, v_old.confirmacao_autor, v_old.confirmacao_em,
    v_old.inicio, v_old.fim, v_new.inicio, v_new.fim, nullif(btrim(p_motivo), ''), p_request_id
  );
  if v_old.serie_id is not null then
    insert into public.agenda_excecoes (serie_id, compromisso_id, profissional_id, ocorrencia_original, acao)
    values (v_old.serie_id, v_old.id, v_actor, v_old.ocorrencia_original, 'modificada')
    on conflict (serie_id, ocorrencia_original) do update
      set compromisso_id = excluded.compromisso_id, acao = excluded.acao;
  end if;
  return v_new;
end;
$$;
revoke all on function public.agenda_reagendar_ocorrencia(uuid, timestamptz, uuid, timestamptz, timestamptz, text) from public, anon;
grant execute on function public.agenda_reagendar_ocorrencia(uuid, timestamptz, uuid, timestamptz, timestamptz, text) to authenticated;

commit;
