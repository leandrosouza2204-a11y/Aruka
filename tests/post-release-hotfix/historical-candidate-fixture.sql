\set ON_ERROR_STOP on
begin;
insert into auth.users (id,instance_id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at)
values ('c0000000-0000-4000-8000-000000000001','00000000-0000-0000-0000-000000000000','authenticated','authenticated','audit-fixture@example.test','',now(),now(),now());
insert into public.planos (id,user_id,nome,duracao_meses,valor,permite_parcelamento,quantidade_parcelas,valor_parcela,intervalo_parcelas_meses,ativo)
values ('c0000000-0000-4000-8000-000000000002','c0000000-0000-4000-8000-000000000001','Fixture audit',6,659.40,true,6,109.90,1,true);
insert into public.alunos (id,user_id,nome,whatsapp,inicio,vencimento,plano,valor,status,acompanhamento_status,acompanhamento_motivo,acompanhamento_motivo_detalhe)
values ('c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000001','Fixture audit','',current_date,current_date+180,'c0000000-0000-4000-8000-000000000002',659.40,'Ativo','ativo','','');
insert into public.aluno_contratos (id,user_id,aluno_id,plano_id,inicio,vencimento,valor,status,origem)
values ('c0000000-0000-4000-8000-000000000004','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000003','c0000000-0000-4000-8000-000000000002',current_date,current_date+180,659.40,'ativo','fixture');
insert into public.pagamentos (id,user_id,aluno_id,plano,valor,data_pagamento,forma_pagamento,parcela,total_parcelas,tipo_movimento,vencimento_novo)
values ('c0000000-0000-4000-8000-000000000005','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000003','Fixture audit',659.40,current_date,'Pix','1',1,'renovacao_plano',current_date+180);
insert into public.acompanhamento_eventos (id,user_id,aluno_id,tipo,ocorrido_em,vencimento_novo,metadata)
values ('c0000000-0000-4000-8000-000000000006','c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000003','plano_renovado',now(),current_date+180,'{"total_parcelas":6}');
insert into public.pagamentos (user_id,aluno_id,plano,valor,data_pagamento,forma_pagamento,parcela,total_parcelas,tipo_movimento,vencimento_novo)
select 'c0000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000003', 'Fixture audit',109.90,current_date+n,'Pix',n::text,6,'pagamento_parcela',current_date+180 from generate_series(2,5) n;
