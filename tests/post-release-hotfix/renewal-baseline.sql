\set ON_ERROR_STOP on
begin;
insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
values ('c0000000-0000-4000-8000-000000000001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hotfix-fixture@example.test', '', now(), now(), now());
insert into public.planos (id, user_id, nome, duracao_meses, valor, permite_parcelamento, quantidade_parcelas, valor_parcela, intervalo_parcelas_meses, ativo)
values ('c0000000-0000-4000-8000-000000000002', 'c0000000-0000-4000-8000-000000000001', 'Plano sintético', 6, 659.40, true, 6, 109.90, 1, true);
insert into public.alunos (id, user_id, nome, whatsapp, inicio, vencimento, plano, valor, status, acompanhamento_status, acompanhamento_motivo, acompanhamento_motivo_detalhe)
values ('c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000001', 'Fixture sintética', '00000000000', current_date, current_date + 30, 'c0000000-0000-4000-8000-000000000002', 659.40, 'Ativo', 'ativo', '', '');
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000001', true);
select public.renovar_aluno_contrato('c0000000-0000-4000-8000-000000000003', 'c0000000-0000-4000-8000-000000000002', current_date, current_date + 180, 659.40, true, 'Pix', '', 'hotfix-baseline-fixture');
select jsonb_build_object('contract', c.valor, 'payment', p.valor, 'installment', p.parcela, 'installments', p.total_parcelas, 'balance_from_payments', greatest(c.valor-p.valor,0), 'event_payment_matches', e.metadata->>'pagamento_id'=p.id::text, 'event_contract_matches', e.metadata->>'new_contract_id'=c.id::text) as baseline
from public.acompanhamento_eventos e join public.aluno_contratos c on c.id::text=e.metadata->>'new_contract_id' join public.pagamentos p on p.id::text=e.metadata->>'pagamento_id'
where e.user_id='c0000000-0000-4000-8000-000000000001' and e.event_key='hotfix-baseline-fixture';
rollback;
