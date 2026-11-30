-- READ ONLY. Scope to one owner and date range before execution.
-- Plan settings may have changed since renewal; no classification proves an error.
-- Bind :owner_id, :from_date and :to_date through the SQL client.
select e.id as event_id, e.aluno_id, c.id as contract_id, p.id as payment_id,
       c.inicio, c.vencimento, c.valor as contract_value, pl.quantidade_parcelas,
       pl.valor_parcela as current_plan_installment_value,
       p.data_pagamento, p.valor as recorded_payment, p.forma_pagamento,
       p.parcela, p.total_parcelas, p.tipo_movimento,
       'REQUIRES_OPERATOR_CONFIRMATION' as classification,
       'Contract and payment linked by renewal event; full payment may be legitimate and plan settings may have changed.' as evidence
from public.acompanhamento_eventos e
join public.aluno_contratos c on c.id::text=e.metadata->>'new_contract_id' and c.user_id=e.user_id and c.aluno_id=e.aluno_id
join public.pagamentos p on p.id::text=e.metadata->>'pagamento_id' and p.user_id=e.user_id and p.aluno_id=e.aluno_id
join public.planos pl on pl.id=c.plano_id and pl.user_id=e.user_id
where e.user_id=:'owner_id'::uuid and e.tipo='plano_renovado'
  and p.data_pagamento between :'from_date'::date and :'to_date'::date
  and pl.permite_parcelamento and p.valor=c.valor and p.parcela='1' and p.total_parcelas=1
order by p.data_pagamento, p.id;
