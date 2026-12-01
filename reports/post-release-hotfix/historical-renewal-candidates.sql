-- READ ONLY. Bind owner_id, from_date and to_date; never infer a confirmed error.
-- This is a candidate search, not a complete audit of contracts without a matching
-- current or historical contract row. Current plan settings can have changed.
with candidates as (
  select p.id as payment_id, p.user_id, p.aluno_id, p.data_pagamento,
         p.valor as recorded_payment, p.forma_pagamento, p.parcela,
         p.total_parcelas, p.tipo_movimento, p.vencimento_novo,
         c.matches as contract_matches, c.contract_id, c.contract_value,
         c.inicio, c.vencimento, c.plan_id, c.plan_installments,
         c.plan_installment_value, c.plan_installment_enabled,
         e.matches as event_matches, e.event_id, e.event_installments
  from public.pagamentos p
  left join lateral (
    select count(*) as matches, (array_agg(c.id order by c.created_at))[1] as contract_id,
           (array_agg(c.valor order by c.created_at))[1] as contract_value,
           (array_agg(c.inicio order by c.created_at))[1] as inicio,
           (array_agg(c.vencimento order by c.created_at))[1] as vencimento,
           (array_agg(c.plano_id order by c.created_at))[1] as plan_id,
           (array_agg(pl.quantidade_parcelas order by c.created_at))[1] as plan_installments,
           (array_agg(pl.valor_parcela order by c.created_at))[1] as plan_installment_value,
           (array_agg(pl.permite_parcelamento order by c.created_at))[1] as plan_installment_enabled
    from public.aluno_contratos c
    left join public.planos pl on pl.id=c.plano_id and pl.user_id=c.user_id
    where c.user_id=p.user_id and c.aluno_id=p.aluno_id
      and c.vencimento=p.vencimento_novo and c.valor=p.valor
  ) c on true
  left join lateral (
    select count(*) as matches, (array_agg(e.id order by e.ocorrido_em))[1] as event_id,
           (array_agg(e.metadata->>'total_parcelas' order by e.ocorrido_em))[1] as event_installments
    from public.acompanhamento_eventos e
    where e.user_id=p.user_id and e.aluno_id=p.aluno_id and e.tipo='plano_renovado'
      and (e.metadata->>'pagamento_id'=p.id::text
        or (nullif(e.metadata->>'pagamento_id','') is null and e.vencimento_novo=p.vencimento_novo
            and e.ocorrido_em >= p.data_pagamento::timestamp - interval '1 day'
            and e.ocorrido_em < p.data_pagamento::timestamp + interval '2 days'))
  ) e on true
  where p.user_id=:'owner_id'::uuid and p.data_pagamento between :'from_date'::date and :'to_date'::date
    and p.tipo_movimento='renovacao_plano' and p.parcela='1' and p.total_parcelas=1
)
select payment_id, aluno_id, contract_id, event_id, data_pagamento, recorded_payment,
       forma_pagamento, parcela, total_parcelas, tipo_movimento, contract_value, inicio, vencimento,
       plan_id, plan_installments, plan_installment_value, event_installments,
       contract_matches, event_matches,
       case when contract_matches=1 and event_matches=1 then 'POTENTIALLY_AFFECTED' else 'INCONCLUSIVE' end as classification,
       'Candidate only; full settlement can be legitimate, plan settings can change, and fallback links require review.' as evidence
from candidates
where contract_matches > 0 and (plan_installment_enabled or event_installments ~ '^([2-9]|[1-9][0-9]+)$')
order by data_pagamento, payment_id;
