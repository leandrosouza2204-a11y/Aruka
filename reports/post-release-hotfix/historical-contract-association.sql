-- Read-only aggregate. Bind owner_id, from_date and to_date.
-- Amounts describe receivables, never changes to cash actually received.
with renewals as (
  select e.id, e.user_id, e.aluno_id, e.ocorrido_em,
         (e.ocorrido_em at time zone 'America/Sao_Paulo')::date as renewal_day,
         count(*) over (partition by e.user_id,e.aluno_id,(e.ocorrido_em at time zone 'America/Sao_Paulo')::date) as renewals_that_day,
         e.vencimento_anterior, e.vencimento_novo, coalesce(e.metadata,'{}'::jsonb) as metadata,
         c.id as contract_id, c.inicio, c.vencimento, c.valor, c.renovado_de_id,
         coalesce(e.metadata->>'total_parcelas' ~ '^([2-9]|[1-9][0-9]+)$',false) as installments_in_event,
         coalesce(plan.permite_parcelamento and plan.quantidade_parcelas > 1,false) as installments_in_current_plan
  from public.acompanhamento_eventos e
  left join lateral (
    select id, inicio, vencimento, valor, renovado_de_id, plano_id
    from (
      select candidate.*, count(*) over () as matches
      from public.aluno_contratos candidate
      where candidate.user_id=e.user_id and candidate.aluno_id=e.aluno_id
        and (candidate.id::text=e.metadata->>'new_contract_id'
          or (nullif(e.metadata->>'new_contract_id','') is null
              and candidate.vencimento=e.vencimento_novo
              and candidate.renovado_de_id is not null
              and abs(extract(epoch from (candidate.created_at-e.ocorrido_em))) < 86400))
    ) choices
    where matches=1
  ) c on true
  left join public.planos plan on plan.id=c.plano_id and plan.user_id=e.user_id
  where e.user_id=:'owner_id'::uuid and e.tipo='plano_renovado'
    and e.ocorrido_em >= (:'from_date'::date::timestamp at time zone 'America/Sao_Paulo')
    and e.ocorrido_em < ((:'to_date'::date+1)::timestamp at time zone 'America/Sao_Paulo')
), evidence as (
  select r.*, previous.id as previous_contract_id,
         coalesce(p.previous_on_renewal,0) as previous_on_renewal,
         coalesce(p.prior_due_matches_without_contract,0) as prior_due_matches_without_contract,
         coalesce(p.possible_legacy_match,0) as possible_legacy_match,
         coalesce(p.amount_in_previous_cycle,0) as amount_in_previous_cycle,
         coalesce(p.amount_in_new_cycle,0) as amount_in_new_cycle,
         coalesce(p.ambiguous_receipts,0) as ambiguous_receipts
  from renewals r
  left join public.aluno_contratos previous on previous.user_id=r.user_id and previous.aluno_id=r.aluno_id
    and previous.id=r.renovado_de_id
  left join lateral (
    select count(*) filter (where previous_on_renewal) as previous_on_renewal,
           count(*) filter (where prior_due_match and previous.id is null) as prior_due_matches_without_contract,
           count(*) filter (where possible_legacy_match) as possible_legacy_match,
           sum(valor) filter (where previous_on_renewal) as amount_in_previous_cycle,
           sum(valor) filter (where new_cycle) as amount_in_new_cycle,
           count(*) filter (where possible_legacy_match and not previous_on_renewal and not new_cycle) as ambiguous_receipts
    from (
      select p.valor,
             p.data_pagamento=r.renewal_day and p.vencimento_novo=r.vencimento_anterior
               and p.vencimento_novo is distinct from r.vencimento_novo as prior_due_match,
             p.data_pagamento=r.renewal_day and r.renewal_day between r.inicio and r.vencimento
               and p.vencimento_novo is distinct from r.vencimento
               and coalesce(p.vencimento_novo in (previous.vencimento,r.vencimento_anterior),false)
               and previous.id is not null as previous_on_renewal,
             coalesce(p.vencimento_novo=r.vencimento
                or p.vencimento_parcela between r.inicio and r.vencimento
                or p.data_pagamento between r.inicio and r.vencimento,false) as possible_legacy_match,
             coalesce(p.vencimento_novo=r.vencimento
                and p.vencimento_novo is distinct from previous.vencimento
                and p.vencimento_novo is distinct from r.vencimento_anterior,false) as new_cycle
      from public.pagamentos p
      where p.user_id=r.user_id and p.aluno_id=r.aluno_id and p.valor>0
        and (r.contract_id is not null or p.data_pagamento=r.renewal_day)
    ) p
  ) p on true
), classified as (
  select *, case
    when contract_id is null or previous_contract_id is null then 'INCONCLUSIVE_MISSING_CONTRACT_LINK'
    when not (installments_in_event or installments_in_current_plan) or valor<=0 then 'OUT_OF_SCOPE'
    when nullif(metadata->>'pagamento_id','') is not null then 'RENEWAL_HAS_RECEIPT'
    when renewals_that_day>1 then 'INCONCLUSIVE_MULTIPLE_RENEWALS_ON_SAME_DAY'
    when previous_on_renewal=0 and possible_legacy_match>0 and ambiguous_receipts>0 then 'INCONCLUSIVE_PAYMENT_LINK'
    when previous_on_renewal=0 then 'NO_SIGNATURE'
    when not (metadata ? 'pagamento_id') or ambiguous_receipts>0 then 'INCONCLUSIVE_UNPAID_RENEWAL'
    when amount_in_new_cycle>=valor then 'LATER_RECEIPTS_COVER_CONTRACT'
    else 'POTENTIAL_WRONG_ASSOCIATION'
  end as classification
  from evidence
)
select classification, count(*) as renewals, sum(previous_on_renewal) as linked_prior_receipts,
       sum(prior_due_matches_without_contract) as unresolved_prior_due_matches,
       count(*) filter (where classification='POTENTIAL_WRONG_ASSOCIATION'
         and amount_in_new_cycle+amount_in_previous_cycle>=valor) as potentially_false_settlements,
       coalesce(sum(least(amount_in_previous_cycle,greatest(valor-amount_in_new_cycle,0)))
         filter (where classification='POTENTIAL_WRONG_ASSOCIATION'),0) as potentially_omitted_receivables
from classified
group by classification
order by classification;
