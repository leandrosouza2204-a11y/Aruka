# Relatório final — Agenda Professional Evolution

A Agenda profissional foi publicada em 08/12/2026. A versão refinada foi aceita pelo operador em G9.17. O encerramento técnico fica registrado na [integração da documentação](https://github.com/leandrosouza2204-a11y/Aruka/pulls?q=is%3Apr+head%3Adocs%2Fagenda-evolution-closeout), após conferir CI, merge, deployment e sincronização da `main`.

## Funcionalidades entregues

A Agenda permite registrar a confirmação manual do aluno, realização, falta e correção protegida de status. O reagendamento mantém a ocorrência e registra as alterações. Edição e cancelamento de séries preservam o escopo aprovado. As operações têm controle transacional, idempotência e isolamento por profissional. O histórico individual oferece indicadores mensais, filtro, paginação e linha do tempo. As mensagens contextuais são preparadas para revisão e envio manual.

O refinamento Global Premium trouxe apresentação responsiva em Light e Dark, rótulo semântico de pendência, títulos de até duas linhas, detalhes com ações organizadas e histórico mobile em Resumo, Atendimentos e Alterações. Os deep links foram verificados no smoke. O operador aprovou a versão, a sessão e o aviso de atualização no PWA já instalado. [Contrato e gates](../../docs/missions/aruka-agenda-professional-evolution.md).

## Publicações e QA

| Entrega | Candidato e merge | CI e deployment |
| --- | --- | --- |
| Agenda funcional | `d8f90d32e05b291cfa2d3d572e9d6dd5f0450be9`. HEAD de integração `789538fbf1ad1055e7999c30e735abee94802be3`. Merge `35a046a3c80fb1b04b38607acc3b73739341e9d5`. [PR #187](https://github.com/leandrosouza2204-a11y/Aruka/pull/187) | [CI 47810845306](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/47810845306) · [Deployment funcional](https://vercel.com/leandrosouzafitness/aruka/989udNbtPyq6BRkVBoCYGGH881Zs) |
| G9.R e G9.R.1 | Checkpoint `a77b0d197a300fa2a15cdbd1e7758ba1f647726c`. Candidato `c24ddccb9841e199913676cc2629ad4542463c8b`. Merge `2edf99820fe4d835f6059e2e399b5bdc5b6fd5ee`. [PR #188](https://github.com/leandrosouza2204-a11y/Aruka/pull/188) | [CI 48159224990](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/48159224990) · [Deployment do refinamento](https://vercel.com/leandrosouzafitness/aruka/8cXZSsHxoxc1XFWh6Dwtj3U6UVKH) |

- A migration `20261206151840_agenda_professional_evolution.sql` foi aplicada na publicação inicial e conferida uma vez entre 46 versões em produção. SHA-256 `16cdb7b6860e1eb23777acfe2f66e6e95aebdeb50933b40226bf63eba58d8465`. Os fingerprints antes e depois da migration coincidiram. O smoke de segurança usou duas sessões sintéticas para verificar isolamento por profissional, grants, acesso próprio e recusa de escrita direta e do RPC legado. [Estado de execução](../../ARUKA-AGENDA-PROFESSIONAL-EVOLUTION-EXECUTION-STATE.md).
- G0–G8 registraram auditoria, contrato, testes dirigidos, 57 asserções pgTAP no QA isolado, concorrência, RLS e regressões da Agenda. G9.R e G9.R.1 passaram por 47 testes dirigidos, lint e build. Em G9.R.1 foram 84 medições em sete larguras, dois temas, 0 px de overflow horizontal e os mesmos 13 valores dos indicadores. A revisão visual aprovou dez comparações sintéticas. [Auditoria](auditoria.md) · [G9.R](g9r/README.md) · [G9.R.1](g9r1/README.md).
- O smoke funcional da produção conferiu criação individual e recorrente, confirmação e classificação, edição, reagendamento, cancelamento, consulta ao histórico e compartilhamento. O smoke dirigido do refinamento cobriu sessão, três visualizações do calendário, detalhes, histórico via RPC, filtro, deep links em visitas novas, Light e Dark e preparação de mensagem sem envio. A paginação e a pendência adicionais foram simuladas no Chrome com a conta sintética, sem gravar compromissos no banco.

## Validação física G9.17

| Evidência do operador | Resultado |
| --- | --- |
| Chrome desktop | `DESKTOP_PHYSICAL = PASS`, 9/9 |
| Android 16 | `ANDROID_16_PHYSICAL = PASS`, 12/12 |
| PWA instalado | 6 aprovados e 1 N/A. `PWA_VERSION = PASS` e `PWA_SESSION = PASS` |
| Aviso de atualização | `PWA_UPDATE_PROMPT = PASS` em avaliação separada |
| Deep link no PWA físico | `PWA_DEEP_LINK_PHYSICAL = NOT_TESTED` |

O checklist totaliza 27 aprovações, zero falhas e um item N/A. Segundo a revisão amostral informada pelo operador, o vídeo de Chrome desktop (aprox. 5min43s) e o vídeo do PWA em Android 16 (aprox. 2min32s) mostram uso cotidiano de calendário, detalhes, histórico, edição, recorrência, formulários e indisponibilidades. Os resultados individuais vêm do checklist. Os vídeos permanecem fora do repositório.

## Cleanup e backup

- Produção. Seis contas de ensaios anteriores estavam ausentes. A inspeção confirmou por inventário e propriedade a conta temporária restante, um compromisso, um aluno, um vínculo e uma requisição de edição. A revogação global eliminou as sessões e a exclusão administrativa no Auth acionou os mecanismos já existentes de exclusão da conta. A conferência posterior encontrou zero resíduos e fingerprints iguais nas seis tabelas da Agenda para os demais profissionais.
- Local. Foram removidos o build regenerável de 13.544.378 bytes, os dois arquivos da conta sintética de 848 bytes e a imagem de cache `public.ecr.aws/supabase/edge-runtime:v1.74.2` de 1.115.170.026 bytes, com ID `a82676277615` e nenhum container dependente. Os perfis de navegador da missão já estavam removidos. As stacks QA exploratória e candidata, redes, volumes existentes, stack principal, imagens compartilhadas, cache de ferramentas, evidências e worktrees independentes foram preservados para reutilização e rastreabilidade. A worktree do refinamento foi reaproveitada para os documentos e a sincronização da `main`. A worktree original mantém sua edição documental preexistente.
- Espaço. A remoção lógica totalizou **1.128.715.252 bytes**. O Windows registrou **9.259.941.888 bytes** livres em C: antes e **9.274.101.760 bytes** depois, aumento líquido de **14.159.872 bytes**. A medida do Windows reflete o espaço disponível no momento da coleta.
- Backup de produção de 07/12/2026 preservado fora do Git. Os dois arquivos listados no manifesto tiveram SHA-256 e tamanho reconferidos, e a ACL segue restrita. `BACKUP_CREATED = PASS`, `BACKUP_INTEGRITY_VERIFIED = PASS` e `RESTORE_REHEARSED = NOT_TESTED`.

## Limitações e custo

- `PWA_INITIAL_FAILURE_ROOT_CAUSE = UNKNOWN`. A validação desta versão confirmou o fluxo observado de atualização e a sessão. O deep link físico permanece `NOT_TESTED`.
- `HISTORY_CHANGE_REASON_PAYLOAD = NOT_AVAILABLE`. A timeline exibe os valores anteriores e posteriores disponíveis e a cobertura da trilha. A ocupação depende de uma capacidade cadastrada e segue indisponível na ausência dessa informação.
- `SAME_VISIT_DEEP_LINK_REOPEN = KNOWN_LIMITATION_NOT_REPRODUCED_BY_OPERATOR`. O smoke automatizado observou deduplicação ao reabrir na mesma visita o compromisso já tratado por deep link. A visita nova passou, e o operador aprovou o cenário correspondente no desktop.
- `ADDITIONAL_RECURRING_COST = BRL 0.00`.

## Handoff de proposta futura

**Aruka Smart Notifications & WhatsApp Business Integration** fica registrada para discussão. Escopo preliminar de PWA, central de notificações, preferências por profissional, lembretes, confirmações pendentes, vencimentos, renovações, check-ins, WhatsApp Cloud API oficial da Meta, confirmação por webhook, reagendamento, isolamento, consumo e viabilidade comercial.

Parâmetros preliminares para discussão incluem confirmação 48 horas antes, reforço 24 horas antes, lembrete 2 horas antes e orçamento experimental de R$ 20,00 mensais. A proposta aguarda decisão do operador sobre requisitos e eventual autorização financeira.
