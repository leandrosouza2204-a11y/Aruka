\set ON_ERROR_STOP on
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values ('c0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hotfix-fixture@example.test', '', now(), now(), now());
insert into public.planos (id, user_id, nome, duracao_meses, valor, permite_parcelamento, quantidade_parcelas, valor_parcela, intervalo_parcelas_meses, ativo)
values ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Plano sintético', 6, 659.40, true, 6, 109.90, 1, true);
insert into public.alunos (id, user_id, nome, whatsapp, inicio, vencimento, plano, valor, status, acompanhamento_status, acompanhamento_motivo, acompanhamento_motivo_detalhe)
values ('c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'Fixture sintética', '00000000000', current_date, current_date + 30, 'c0000000-0000-4000-8000-000000000002', 659.40, 'Ativo', 'ativo', '', '');
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000001', true);
do $$
declare r jsonb; r2 jsonb; p public.pagamentos%rowtype; c public.aluno_contratos%rowtype; n integer;
begin
 r := public.renovar_aluno_contrato_v2('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'primeira',109.90,'Pix','','hotfix-v2-fixture');
 r2 := public.renovar_aluno_contrato_v2('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'primeira',109.90,'Pix','','hotfix-v2-fixture');
 select * into p from public.pagamentos where id=(r->>'payment_id')::uuid;
 select * into c from public.aluno_contratos where id=(r->>'new_contract_id')::uuid;
 select count(*) into n from public.pagamentos where aluno_id=c.aluno_id;
 if p.valor<>109.90 or p.parcela<>'1' or p.total_parcelas<>6 or c.valor<>659.40 or n<>1 or r->>'new_contract_id'<>r2->>'new_contract_id' or r2->>'replayed'<>'true' then raise exception 'REGRESSION_FAILED'; end if;
 for n in 2..6 loop
   insert into public.pagamentos (user_id,aluno_id,plano,data_pagamento,valor,forma_pagamento,parcela,total_parcelas,tipo_movimento,vencimento_parcela,vencimento_novo)
   values (c.user_id,c.aluno_id,'Plano sintético',current_date,109.90,'Pix',n::text,6,'pagamento_parcela',(current_date + ((n-1) * interval '1 month'))::date,c.vencimento);
   if (select sum(valor) from public.pagamentos where aluno_id=c.aluno_id) <> 109.90*n then raise exception 'INSTALLMENT_TOTAL_FAILED_%', n; end if;
   if 659.40-(select sum(valor) from public.pagamentos where aluno_id=c.aluno_id) <> 659.40-109.90*n then raise exception 'INSTALLMENT_BALANCE_FAILED_%', n; end if;
 end loop;
 begin
   perform public.renovar_aluno_contrato_v2('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'integral',659.40,'Pix','','hotfix-v2-fixture');
   raise exception 'CONFLICT_ACCEPTED';
 exception when raise_exception then if sqlerrm <> 'IDEMPOTENCY_KEY_CONFLICT' then raise; end if; end;
 raise notice 'FIRST_PAYMENT_AND_RETRY_PASS contract=659.40 received=109.90 balance=549.50';
end $$;
do $$
declare r jsonb; n integer;
begin
  r := public.renovar_aluno_contrato_v2('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'integral',659.40,'Pix','','hotfix-full');
  if (select valor from public.pagamentos where id=(r->>'payment_id')::uuid) <> 659.40 then raise exception 'FULL_PAYMENT_FAILED'; end if;
  r := public.renovar_aluno_contrato_v2('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'nenhum',0,'Pix','','hotfix-none');
  if r->>'payment_id' is not null then raise exception 'NO_PAYMENT_FAILED'; end if;
  select count(*) into n from public.aluno_contratos where aluno_id='c0000000-0000-4000-8000-000000000003';
  begin
    perform public.renovar_aluno_contrato_v2('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'primeira',109.90,'Pix','','hotfix-rollback');
    raise exception 'FORCED_ROLLBACK';
  exception when raise_exception then if sqlerrm <> 'FORCED_ROLLBACK' then raise; end if; end;
  if n <> (select count(*) from public.aluno_contratos where aluno_id='c0000000-0000-4000-8000-000000000003') or exists(select 1 from public.acompanhamento_eventos where event_key='hotfix-rollback') then raise exception 'ROLLBACK_FAILED'; end if;
  begin
    perform public.renovar_aluno_contrato('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,true,'Pix','','legacy-guard');
    raise exception 'LEGACY_GUARD_FAILED';
  exception when raise_exception then if sqlerrm <> 'LEGACY_INSTALLMENT_PAYMENT_UNSUPPORTED' then raise; end if; end;
  raise notice 'FULL_NONE_ROLLBACK_LEGACY_GUARD_PASS';
end $$;
do $$
begin
  perform set_config('request.jwt.claim.sub','c0000000-0000-4000-8000-000000000099',true);
  begin
    perform public.renovar_aluno_contrato_v2('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'primeira',109.90,'Pix','','other-owner');
    raise exception 'OWNER_ISOLATION_FAILED';
  exception when raise_exception then if sqlerrm <> 'ALUNO_NOT_FOUND' then raise; end if; end;
  raise notice 'OWNER_ISOLATION_PASS';
end $$;
rollback;
