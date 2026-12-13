# Prontidão local e futura publicação

| Critério | Estado |
| --- | --- |
| `RC_LOCAL_QUALIFICATION` | `READY_WITH_ACCEPTED_PWA_RISK` |
| `MISSION_STATUS` | `CONTINUE_REQUIRED` |
| `RELEASE_AUTHORIZATION` | `AUTHORIZED` |
| `REMOTE_QUALIFICATION` | `PASS` |
| `PHYSICAL_VALIDATION` | Desktop e Android com `PASS` funcional. Seletor Android em correção visual |
| `SUPABASE_QUOTA_HEADROOM` | `PASS` |
| `VERCEL_TECHNICAL_CAPACITY` | `PASS` no escopo das métricas comprovadas |
| `VERCEL_COMMERCIAL_ELIGIBILITY` | `UNVERIFIED` |
| `VERCEL_CONTRACTUAL_RISK` | `ACCEPTED_BY_OPERATOR` |
| `INTERNAL_RELEASE_HOLD` | `REMOVED_BY_OPERATOR` |
| `BACKUP_STATUS` | `CREATED_AND_INTEGRITY_VERIFIED` |
| `RESTORE_REHEARSAL_STATUS` | `NOT_TESTED` |
| `DRY_RUN_STATUS` | `PASS` · 11 autorizadas e uma adicional listadas na ordem esperada |
| `NEXT_PENDING_GATE` | `G14.R` · correção e validação física do seletor de horário no Android |

Em 13/12/2026, o operador forneceu evidência visual do Supabase Free com 9 de 500.000 invocações no ciclo de 04/12/2026 a 04/01/2027 e do Vercel Hobby com cerca de 503 MB de 100 GB de transferência em 30 dias. No modo SQL, a Central gera zero invocações Edge. O cenário de uma invocação por ciclo de cinco minutos projetaria 8.937 no período de 31 dias, incluindo as nove já observadas. O backup continua íntegro e a produção tem 58 versões. O deploy, o smoke e os testes funcionais do PWA em desktop e Android passaram. O scheduler aguarda a validação física do seletor corrigido. [Publicação e smoke](production-rollout.md) · [Preflight e backup](publication-preflight.md)

| Frontend | Banco | Comportamento esperado |
| --- | --- | --- |
| Anterior | Anterior | Referência existente |
| Anterior | Novo | Módulos atuais seguem a cadeia publicada. Scheduler exige operação separada |
| Novo | Anterior | Central e preferências exibem erro recuperável. Os módulos existentes conservam suas rotas |
| Novo | Novo | Central, Agenda, contratos, parcelas, check-ins e lembretes pontuais disponíveis conforme a execução do scheduler |
| PWA instalado em versão anterior | Novo | A espera após confirmação foi reproduzida em uma aba, no Chrome headless e gráfico, e voltou a ocorrer em duas abas no build final. A recuperação após fechar e reabrir no mesmo perfil passou |
| Novo | Novo, scheduler desabilitado | Consulta e alterações de estado disponíveis sobre o histórico já gerado |
| Novo | Novo, scheduler ativo | Lote recorrente de 100 por domínio. Web Push exige configuração e ativação específicas |

## Sequência para uma janela autorizada

A documentação operacional do Aruka registra deploy automático a partir da `main`. Confirmar a configuração real no preflight autorizado. Com esse fluxo, a verificação de schema e segurança no destino precisa passar antes do merge. Se o preflight encontrar outro gatilho, preservar a mesma ordem entre banco validado e publicação do frontend. [Procedimento Agenda](../../docs/missions/aruka-agenda-professional-evolution.md)

| Passo | Operação posterior |
| --- | --- |
| A | Registrar a autorização explícita, já concedida para esta missão. Confirmar a disponibilidade do operador na janela de alteração de produção. |
| B | Fazer preflight remoto somente leitura. Conferir o commit publicado, `main`, histórico do banco, gatilho de deployment, URLs e estado do scheduler. |
| C | Confirmar cotas, consumo, disponibilidade técnica para builds e a condição contratual da hospedagem. |
| D | Fazer backup proporcional de schema e dados afetados e preparar o procedimento de recuperação. |
| E | Executar o dry-run exato da lista de migrations e comparar seus hashes e ordem com o candidato. |
| F | Fazer push da branch de trabalho, PR e CI. Confirmar que o preview, se houver, usa o ambiente permitido. |
| G | Conferir CI, revisão e mergeabilidade. Manter o merge retido até o passo I. |
| H | Aplicar somente as migrations autorizadas no destino verificado. |
| I | Verificar schema, segurança, RLS, grants, histórico e compatibilidade com frontend anterior. Qualquer falha mantém o merge retido. |
| J | Fazer merge e acompanhar o deployment ligado ao commit. |
| K | Fazer smoke com o scheduler desativado. Verificar Central, permissões, preferências, rotas e versão servida. |
| L | Validar a atualização do PWA instalado em dispositivos físicos autorizados, incluindo uma e duas abas ou janelas e recuperação manual no mesmo perfil. |
| M | Com o smoke e a validação física aprovados, ativar o scheduler somente SQL. |
| N | Confirmar geração interna, contador, leitura, histórico, isolamento e que o Web Push segue desligado. |
| O | Em etapa independente, qualificar Edge hospedado, VAPID, inscrição revogável e entrega sintética em desktop e Android autorizados. |
| P | Ativar o transporte de forma controlada após a aprovação dos testes reais, no escopo da autorização já registrada. |
| Q | Registrar evidências, revogar inscrições e segredos temporários, retirar jobs de teste e conferir `main` limpa e sincronizada. |

## Ativação em duas etapas

**Etapa A.** A Central opera com o único job `aruka-smart-notifications` no modo somente SQL. A ativação usa `supabase/operations/smart_notifications_schedule.sql`. A geração interna, os estados de leitura e o histórico são independentes da inscrição.

**Etapa B.** O transporte entra em operação após qualificação do Edge hospedado, configuração de VAPID, inscrição, entrega sintética e validação física. A promoção para Web Push usa `supabase/operations/smart_notifications_enable_push.sql` com o mesmo nome de job. O retorno imediato ao modo interno é reaplicar `supabase/operations/smart_notifications_schedule.sql`, preservando tabelas e histórico. Se for preciso parar também a geração interna, desagendar somente esse job.

Para Web Push, qualificar a Edge Function no runtime hospedado com o transporte ainda desativado. Configurar VAPID no servidor, com somente a chave pública no bundle, e as duas entradas de Vault previstas em `supabase/operations/smart_notifications_enable_push.sql`. Confirmar que os logs não contêm endpoints ou chaves. Executar o smoke com equipamento autorizado e volume baixo antes de habilitar o transporte. O mesmo nome de job é usado para que não existam dois ciclos concorrentes.

A recuperação imediata é desagendar apenas `aruka-smart-notifications` ou voltar o job para a operação somente SQL. Manter tabelas aditivas e histórico, voltar o bundle caso necessário e conferir a atualização do PWA. Se for necessária reversão de schema, preparar uma migration corretiva e ensaiar restauração em QA isolado antes de aplicar. A restauração de produção não foi ensaiada nesta fase.

Para a verificação física, testar Chrome desktop e PWA instalado em Android e iOS compatíveis. Confirmar permissão após clique, recebimento com aplicativo fechado, tela bloqueada genérica, abertura da central na janela correta, isolamento ao trocar de conta, sessão e tema preservados, atualização sem loop. Registrar sistema e versão do navegador, e separar evidência física de emulação.

O checkpoint `c1356dd` projeta parcelas com as regras de Financeiro e revalida pagamento e renovação antes da entrega. A stack isolada registrou 58 migrations e [os hashes da missão](migrations.sha256). O conceito visual e o contrato de acompanhamento foram aprovados. A nova fonte de treino e avaliação passou em Auth/PostgREST, no ciclo SQL e na interface compartilhada. [Contrato de acompanhamento](monitoring-proposal.md)

O upgrade automático apresentou falha em uma e duas abas. A causa raiz está em aberto. O operador aceitou o risco condicionado, e a recuperação passou com o build final tanto a partir de `35cfe790` quanto entre builds com orientação assistida. Como o primeiro upgrade usa a interface anterior, a comunicação da janela deve orientar a salvar o trabalho aberto, fechar todas as abas ou janelas do Aruka e reabrir no mesmo perfil. Manter o scheduler desativado se houver falha de recuperação, perda de dados ou indisponibilidade persistente durante a validação física. [Qualificação do PWA](pwa-upgrade.md) · [Identificação do candidato](g9-evidence.md)

A Central pode ser ativada de forma independente após autorização e smoke de publicação. A inscrição efêmera no Chrome gráfico local foi confirmada e revogada. Envio pelo provedor, Edge hospedado e dispositivos físicos continuam `NOT_TESTED`. Qualificar primeiro o transporte em ambiente aprovado, testar entrega sintética em desktop e Android e comparar a atualização do PWA instalado à linha de produção. Ao encerrar, revogar inscrições e segredos temporários, desagendar jobs de QA, guardar evidências e conferir `main` limpa e sincronizada. [Qualificação de Web Push](web-push-qualification.md)

`PRODUCTION_ACTIVATION = NOT_AUTHORIZED`, `WHATSAPP_INTEGRATION = DEFERRED` e `ADDITIONAL_RECURRING_COST = BRL_0`. [Contrato de extensão futura](whatsapp-adapter-contract.md)
