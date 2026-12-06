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

-- All protected occurrence mutations acquire the series before the row. The
-- series lock also conflicts with FK key-share locks for concurrent inserts.
create or replace function private.agenda_lock_serie_ocorrencia(p_id uuid, p_actor uuid)
returns void language plpgsql security invoker set search_path = ''
as $$
declare v_serie uuid;
begin
  select serie_id into v_serie from public.agenda_compromissos
    where id = p_id and profissional_id = p_actor;
  if not found then raise exception using errcode = 'P0002', message = 'AGENDA_COMMITMENT_NOT_FOUND'; end if;
  if v_serie is not null then
    perform 1 from public.agenda_series where id = v_serie and profissional_id = p_actor for update;
    if not found then raise exception using errcode = 'P0002', message = 'AGENDA_SERIES_NOT_FOUND'; end if;
  end if;
end;
$$;
revoke all on function private.agenda_lock_serie_ocorrencia(uuid, uuid) from public, anon, authenticated;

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
  perform private.agenda_lock_serie_ocorrencia(p_compromisso_id, v_actor);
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
  perform private.agenda_lock_serie_ocorrencia(p_compromisso_id, v_actor);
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

-- Private replay ledger allows metadata-only edits to be idempotent without
-- inventing a rescheduling event. Cascading deletion preserves account cleanup.
create table private.agenda_edicao_requests (
  profissional_id uuid not null,
  compromisso_id uuid not null,
  request_id uuid not null,
  payload jsonb not null,
  primary key (profissional_id, compromisso_id, request_id),
  foreign key (compromisso_id, profissional_id)
    references public.agenda_compromissos(id, profissional_id) on delete cascade
);
revoke all on private.agenda_edicao_requests from public, anon, authenticated;

create or replace function public.agenda_editar_ocorrencia(
  p_compromisso_id uuid, p_versao timestamptz, p_request_id uuid,
  p_titulo text, p_tipo text, p_inicio timestamptz, p_fim timestamptz,
  p_observacoes text, p_aluno_ids uuid[], p_motivo text default null
) returns public.agenda_compromissos
language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_old public.agenda_compromissos%rowtype;
  v_new public.agenda_compromissos%rowtype;
  v_ids uuid[];
  v_payload jsonb;
  v_previous jsonb;
begin
  if v_actor is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if p_compromisso_id is null or p_versao is null or p_request_id is null
    or char_length(btrim(coalesce(p_titulo, ''))) not between 1 and 160
    or p_tipo is null or p_tipo not in ('atendimento', 'pessoal', 'bloqueio', 'outro')
    or p_inicio is null or p_fim is null or p_fim <= p_inicio or p_fim > p_inicio + interval '24 hours'
    or char_length(coalesce(p_observacoes, '')) > 2000 then
    raise exception using errcode = '22023', message = 'AGENDA_INVALID_REQUEST';
  end if;
  select coalesce(array_agg(distinct aluno_id order by aluno_id), '{}'::uuid[]) into v_ids
    from unnest(coalesce(p_aluno_ids, '{}'::uuid[])) as aluno_id where aluno_id is not null;
  if p_tipo = 'atendimento' and cardinality(v_ids) = 0 then
    raise exception using errcode = '22023', message = 'AGENDA_STUDENT_REQUIRED';
  end if;
  perform private.agenda_lock_serie_ocorrencia(p_compromisso_id, v_actor);
  select * into v_old from public.agenda_compromissos
    where id = p_compromisso_id and profissional_id = v_actor for update;
  if not found then raise exception using errcode = 'P0002', message = 'AGENDA_COMMITMENT_NOT_FOUND'; end if;
  v_payload := jsonb_build_object('versao', p_versao, 'titulo', btrim(p_titulo), 'tipo', p_tipo,
    'inicio', p_inicio, 'fim', p_fim, 'observacoes', coalesce(p_observacoes, ''),
    'alunos', to_jsonb(v_ids), 'motivo', nullif(btrim(p_motivo), ''));
  select payload into v_previous from private.agenda_edicao_requests
    where profissional_id = v_actor and compromisso_id = p_compromisso_id and request_id = p_request_id;
  if found then
    if v_previous is distinct from v_payload then raise exception using errcode = '22023', message = 'AGENDA_REQUEST_ID_REUSED'; end if;
    return v_old;
  end if;
  if v_old.updated_at is distinct from p_versao then raise exception using errcode = '40001', message = 'AGENDA_STALE_VERSION'; end if;
  if v_old.status not in ('agendado', 'confirmado') then raise exception using errcode = '22023', message = 'AGENDA_FINAL_STATE'; end if;
  if (select count(*) from public.alunos a where a.id = any(v_ids) and a.user_id = v_actor) <> cardinality(v_ids) then
    raise exception using errcode = '42501', message = 'AGENDA_STUDENT_OWNER_MISMATCH';
  end if;
  if v_old.inicio is distinct from p_inicio or v_old.fim is distinct from p_fim then
    perform public.agenda_reagendar_ocorrencia(p_compromisso_id, p_versao, p_request_id, p_inicio, p_fim, p_motivo);
  end if;
  update public.agenda_compromissos set titulo = btrim(p_titulo), tipo = p_tipo,
    observacoes = coalesce(p_observacoes, ''), is_exception = (serie_id is not null)
    where id = p_compromisso_id and profissional_id = v_actor returning * into v_new;
  delete from public.agenda_participantes where compromisso_id = p_compromisso_id and profissional_id = v_actor;
  insert into public.agenda_participantes (compromisso_id, aluno_id, profissional_id)
    select p_compromisso_id, aluno_id, v_actor from unnest(v_ids) as aluno_id;
  if v_old.serie_id is not null then
    insert into public.agenda_excecoes (serie_id, compromisso_id, profissional_id, ocorrencia_original, acao)
      values (v_old.serie_id, v_old.id, v_actor, v_old.ocorrencia_original, 'modificada')
      on conflict (serie_id, ocorrencia_original) do update set compromisso_id = excluded.compromisso_id, acao = excluded.acao;
  end if;
  insert into private.agenda_edicao_requests (profissional_id, compromisso_id, request_id, payload)
    values (v_actor, p_compromisso_id, p_request_id, v_payload);
  return v_new;
end;
$$;
revoke all on function public.agenda_editar_ocorrencia(uuid, timestamptz, uuid, text, text, timestamptz, timestamptz, text, uuid[], text) from public, anon;
grant execute on function public.agenda_editar_ocorrencia(uuid, timestamptz, uuid, text, text, timestamptz, timestamptz, text, uuid[], text) to authenticated;

-- Preview is a value to compare, never authority to mutate. Execution must
-- lock the owning series and its rows before recomputing this exact snapshot.
create or replace function public.agenda_previa_serie(p_compromisso_id uuid, p_operacao text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_anchor public.agenda_compromissos%rowtype;
  v_result jsonb;
begin
  if v_actor is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if p_operacao is null or p_operacao not in ('editar', 'cancelar') then
    raise exception using errcode = '22023', message = 'AGENDA_INVALID_SCOPE';
  end if;
  select * into v_anchor from public.agenda_compromissos
    where id = p_compromisso_id and profissional_id = v_actor;
  if not found or v_anchor.serie_id is null then
    raise exception using errcode = 'P0002', message = 'AGENDA_SERIES_NOT_FOUND';
  end if;
  with candidates as (
    select c.id, c.updated_at,
      (c.inicio > clock_timestamp() and c.status in ('agendado', 'confirmado')
        and not c.is_exception and (p_operacao = 'cancelar' or c.ocorrencia_original >= v_anchor.ocorrencia_original)) as elegivel
    from public.agenda_compromissos c
    where c.serie_id = v_anchor.serie_id and c.profissional_id = v_actor
  )
  select jsonb_build_object('serie_id', v_anchor.serie_id, 'ancora', p_compromisso_id, 'ancora_versao', v_anchor.updated_at,
    'operacao', p_operacao,
    'itens', coalesce(jsonb_agg(jsonb_build_object('id', id, 'versao', updated_at) order by id)
      filter (where elegivel), '[]'::jsonb),
    'afetados', count(*) filter (where elegivel),
    'preservados', count(*) filter (where not elegivel)) into v_result from candidates;
  return v_result;
end;
$$;
revoke all on function public.agenda_previa_serie(uuid, text) from public, anon;
grant execute on function public.agenda_previa_serie(uuid, text) to authenticated;

create table private.agenda_serie_requests (
  profissional_id uuid not null,
  serie_id uuid not null references public.agenda_series(id) on delete cascade,
  request_id uuid not null,
  payload jsonb not null,
  resultado jsonb not null,
  primary key (profissional_id, serie_id, request_id)
);
revoke all on private.agenda_serie_requests from public, anon, authenticated;

create or replace function public.agenda_cancelar_serie_protegida(
  p_compromisso_id uuid, p_previa jsonb, p_request_id uuid
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_serie uuid;
  v_previa jsonb;
  v_registro private.agenda_serie_requests%rowtype;
  v_item jsonb;
  v_result jsonb;
begin
  if v_actor is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if p_compromisso_id is null or p_previa is null or p_request_id is null then
    raise exception using errcode = '22023', message = 'AGENDA_INVALID_REQUEST';
  end if;
  select serie_id into v_serie from public.agenda_compromissos
    where id = p_compromisso_id and profissional_id = v_actor;
  if not found or v_serie is null then raise exception using errcode = 'P0002', message = 'AGENDA_SERIES_NOT_FOUND'; end if;
  -- Parent row lock also serializes new child references through the FK.
  perform 1 from public.agenda_series where id = v_serie and profissional_id = v_actor for update;
  if not found then raise exception using errcode = 'P0002', message = 'AGENDA_SERIES_NOT_FOUND'; end if;
  select * into v_registro from private.agenda_serie_requests
    where profissional_id = v_actor and serie_id = v_serie and request_id = p_request_id;
  if found then
    if v_registro.payload is distinct from p_previa then raise exception using errcode = '22023', message = 'AGENDA_REQUEST_ID_REUSED'; end if;
    return v_registro.resultado;
  end if;
  perform 1 from public.agenda_compromissos where serie_id = v_serie and profissional_id = v_actor order by id for update;
  v_previa := public.agenda_previa_serie(p_compromisso_id, 'cancelar');
  if v_previa is distinct from p_previa then
    raise exception using errcode = '40001', message = 'AGENDA_STALE_PREVIEW';
  end if;
  for v_item in select value from jsonb_array_elements(v_previa->'itens') loop
    perform public.agenda_transicionar_status((v_item->>'id')::uuid, 'cancelado',
      (v_item->>'versao')::timestamptz, p_request_id, null, null);
  end loop;
  v_result := jsonb_build_object('serie_id', v_serie, 'cancelados', (v_previa->>'afetados')::integer,
    'preservados', (v_previa->>'preservados')::integer);
  insert into private.agenda_serie_requests (profissional_id, serie_id, request_id, payload, resultado)
    values (v_actor, v_serie, p_request_id, p_previa, v_result);
  return v_result;
end;
$$;
revoke all on function public.agenda_cancelar_serie_protegida(uuid, jsonb, uuid) from public, anon;
grant execute on function public.agenda_cancelar_serie_protegida(uuid, jsonb, uuid) to authenticated;

create or replace function public.agenda_editar_serie_protegida(
  p_compromisso_id uuid, p_previa jsonb, p_request_id uuid,
  p_titulo text, p_tipo text, p_inicio timestamptz, p_fim timestamptz,
  p_observacoes text, p_aluno_ids uuid[], p_motivo text default null
) returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_anchor public.agenda_compromissos%rowtype;
  v_old public.agenda_compromissos%rowtype;
  v_new public.agenda_compromissos%rowtype;
  v_previous private.agenda_serie_requests%rowtype;
  v_previa jsonb;
  v_payload jsonb;
  v_result jsonb;
  v_ids uuid[];
  v_item jsonb;
  v_delta interval;
  v_duration interval;
begin
  if v_actor is null then raise exception using errcode = '28000', message = 'AUTH_REQUIRED'; end if;
  if p_compromisso_id is null or p_previa is null or p_request_id is null
    or char_length(btrim(coalesce(p_titulo, ''))) not between 1 and 160
    or p_tipo is null or p_tipo not in ('atendimento', 'pessoal', 'bloqueio', 'outro')
    or p_inicio is null or p_fim is null or p_fim <= p_inicio or p_fim > p_inicio + interval '24 hours'
    or char_length(coalesce(p_observacoes, '')) > 2000 then
    raise exception using errcode = '22023', message = 'AGENDA_INVALID_REQUEST';
  end if;
  select coalesce(array_agg(distinct aluno_id order by aluno_id), '{}'::uuid[]) into v_ids
    from unnest(coalesce(p_aluno_ids, '{}'::uuid[])) as aluno_id where aluno_id is not null;
  if p_tipo = 'atendimento' and cardinality(v_ids) = 0 then raise exception using errcode = '22023', message = 'AGENDA_STUDENT_REQUIRED'; end if;
  if (select count(*) from public.alunos a where a.id = any(v_ids) and a.user_id = v_actor) <> cardinality(v_ids) then
    raise exception using errcode = '42501', message = 'AGENDA_STUDENT_OWNER_MISMATCH';
  end if;
  perform private.agenda_lock_serie_ocorrencia(p_compromisso_id, v_actor);
  select * into v_anchor from public.agenda_compromissos where id = p_compromisso_id and profissional_id = v_actor;
  if not found or v_anchor.serie_id is null then raise exception using errcode = 'P0002', message = 'AGENDA_SERIES_NOT_FOUND'; end if;
  v_payload := jsonb_build_object('previa', p_previa, 'titulo', btrim(p_titulo), 'tipo', p_tipo,
    'inicio', p_inicio, 'fim', p_fim, 'observacoes', coalesce(p_observacoes, ''),
    'alunos', to_jsonb(v_ids), 'motivo', nullif(btrim(p_motivo), ''));
  select * into v_previous from private.agenda_serie_requests
    where profissional_id = v_actor and serie_id = v_anchor.serie_id and request_id = p_request_id;
  if found then
    if v_previous.payload is distinct from v_payload then raise exception using errcode = '22023', message = 'AGENDA_REQUEST_ID_REUSED'; end if;
    return v_previous.resultado;
  end if;
  perform 1 from public.agenda_compromissos where serie_id = v_anchor.serie_id and profissional_id = v_actor order by id for update;
  -- Re-read after locking; the anchor can itself have changed before our locks.
  select * into v_anchor from public.agenda_compromissos where id = p_compromisso_id and profissional_id = v_actor;
  v_previa := public.agenda_previa_serie(p_compromisso_id, 'editar');
  if v_previa is distinct from p_previa then raise exception using errcode = '40001', message = 'AGENDA_STALE_PREVIEW'; end if;
  if (v_previa->>'afetados')::integer = 0 then raise exception using errcode = '22023', message = 'AGENDA_NO_ELIGIBLE_OCCURRENCES'; end if;
  v_delta := p_inicio - v_anchor.inicio;
  v_duration := p_fim - p_inicio;
  set constraints public.agenda_no_overlap deferred;
  for v_item in select value from jsonb_array_elements(v_previa->'itens') loop
    select * into v_old from public.agenda_compromissos where id = (v_item->>'id')::uuid and profissional_id = v_actor;
    update public.agenda_compromissos set titulo = btrim(p_titulo), tipo = p_tipo,
      observacoes = coalesce(p_observacoes, ''), inicio = v_old.inicio + v_delta,
      fim = v_old.inicio + v_delta + v_duration,
      status = case when v_old.status = 'confirmado' and (v_old.inicio is distinct from v_old.inicio + v_delta or v_old.fim is distinct from v_old.inicio + v_delta + v_duration) then 'agendado' else v_old.status end,
      confirmacao_origem = case when v_old.inicio is distinct from v_old.inicio + v_delta or v_old.fim is distinct from v_old.inicio + v_delta + v_duration then null else v_old.confirmacao_origem end,
      confirmacao_autor = case when v_old.inicio is distinct from v_old.inicio + v_delta or v_old.fim is distinct from v_old.inicio + v_delta + v_duration then null else v_old.confirmacao_autor end,
      confirmacao_em = case when v_old.inicio is distinct from v_old.inicio + v_delta or v_old.fim is distinct from v_old.inicio + v_delta + v_duration then null else v_old.confirmacao_em end
    where id = v_old.id and profissional_id = v_actor returning * into v_new;
    if v_old.inicio is distinct from v_new.inicio or v_old.fim is distinct from v_new.fim then
      insert into public.agenda_eventos (compromisso_id, profissional_id, autor_id, tipo, status_anterior, status_novo,
        confirmacao_origem_anterior, confirmacao_autor_anterior, confirmacao_em_anterior,
        inicio_anterior, fim_anterior, inicio_novo, fim_novo, motivo, client_request_id)
      values (v_old.id, v_actor, v_actor, 'reagendamento', v_old.status, v_new.status,
        v_old.confirmacao_origem, v_old.confirmacao_autor, v_old.confirmacao_em,
        v_old.inicio, v_old.fim, v_new.inicio, v_new.fim, nullif(btrim(p_motivo), ''), p_request_id);
    end if;
    delete from public.agenda_participantes where compromisso_id = v_old.id and profissional_id = v_actor;
    insert into public.agenda_participantes (compromisso_id, aluno_id, profissional_id)
      select v_old.id, aluno_id, v_actor from unnest(v_ids) as aluno_id;
  end loop;
  update public.agenda_series set titulo = btrim(p_titulo), tipo = p_tipo, observacoes = coalesce(p_observacoes, ''),
    duracao_minutos = floor(extract(epoch from v_duration) / 60)::integer
    where id = v_anchor.serie_id and profissional_id = v_actor;
  v_result := jsonb_build_object('serie_id', v_anchor.serie_id, 'atualizados', (v_previa->>'afetados')::integer,
    'preservados', (v_previa->>'preservados')::integer);
  insert into private.agenda_serie_requests (profissional_id, serie_id, request_id, payload, resultado)
    values (v_actor, v_anchor.serie_id, p_request_id, v_payload, v_result);
  return v_result;
end;
$$;
revoke all on function public.agenda_editar_serie_protegida(uuid, jsonb, uuid, text, text, timestamptz, timestamptz, text, uuid[], text) from public, anon;
grant execute on function public.agenda_editar_serie_protegida(uuid, jsonb, uuid, text, text, timestamptz, timestamptz, text, uuid[], text) to authenticated;

-- Writes must go through the checked RPCs above. The pre-existing creation
-- RPC validates auth.uid(), professional eligibility and ownership of every
-- selected student; it needs definer rights after the table grants are revoked.
-- Old edit/status/cancel RPCs cannot enforce the new invariant and must not
-- remain callable by clients, including stale PWA clients.
revoke insert, update, delete, truncate, references, trigger on public.agenda_series, public.agenda_compromissos, public.agenda_participantes, public.agenda_excecoes from public, anon, authenticated;
revoke all on function public.agenda_atualizar_compromisso(uuid, text, text, text, timestamptz, timestamptz, text, uuid[]) from public, anon, authenticated;
revoke all on function public.agenda_atualizar_status(uuid, text) from public, anon, authenticated;
revoke all on function public.agenda_cancelar_compromisso(uuid, text) from public, anon, authenticated;
alter function public.agenda_criar_compromisso(text, text, timestamptz, timestamptz, text, uuid[], jsonb, uuid, text) security definer;

commit;
