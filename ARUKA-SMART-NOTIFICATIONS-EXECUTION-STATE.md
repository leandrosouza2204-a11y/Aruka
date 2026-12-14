# Aruka Smart Notifications — estado de execução

## 14/12/2026 — G14.R.1, padronização com a Agenda

O operador manteve o Aruka para gerenciamento próprio, adiou a comercialização por tempo indeterminado e conservou o MFit para treinos e avaliações. `ARUKA_PRODUCT_STRATEGY = PERSONAL_MANAGEMENT` · `COMMERCIAL_PRODUCT_STRATEGY = DEFERRED_INDEFINITELY` · `WORKOUT_MODULE_EVOLUTION = DEFERRED` · `MFIT_WORKOUT_AND_ASSESSMENT_USAGE = RETAINED`.

`VERCEL_HOSTING = RETAINED` · `VERCEL_PLAN = HOBBY` · `VERCEL_TECHNICAL_CAPACITY = PASS` · `VERCEL_COMMERCIAL_ELIGIBILITY = UNVERIFIED` · `VERCEL_CONTRACTUAL_RISK = ACCEPTED_BY_OPERATOR` · `INTERNAL_RELEASE_HOLD = REMOVED_BY_OPERATOR` · `CLOUDFLARE_MIGRATION = ARCHIVED`. A aceitação é do operador. A elegibilidade contratual segue sem comprovação.

| Campo | Estado |
| --- | --- |
| `MISSION` | `ARUKA_SMART_NOTIFICATIONS` |
| `MISSION_STATUS` | `CONTINUE_REQUIRED` |
| `CURRENT_GATE` | `G14.R.1` |
| `LAST_COMPLETED_GATE` | `G13.3` · smoke autenticado aprovado. `G14_FUNCTIONAL_VALIDATION = PASS` |
| `NEXT_PENDING_GATE` | `G14.R.1` · PR, CI, publicação e validação física final |
| `STOP_REASON` | `NONE` · execução em andamento |
| `G10.4` | Capacidade técnica aprovada no escopo das métricas verificadas, com conferência dirigida de build |
| `G10.5` | `PASS` · backup protegido de schema e catálogo verificado |
| `G10.6` | `PASS` · dry-run original confirmou 11 migrations e a simulação incremental confirmou o catálogo de 12 |
| `G10.R` | `PASS` no QA dirigido. Revisão de treino e avaliação física pausadas. Check-in periódico, Agenda e Financeiro preservados |
| `RELEASE_AUTHORIZATION` | `AUTHORIZED` no escopo e na ordem do roteiro de publicação |
| `RC_LOCAL_QUALIFICATION` | `READY_WITH_ACCEPTED_RESIDUAL_RISKS` no escopo local. Migration incremental autorizada para aplicação após CI |
| `PRODUCT_RC` | `b6a1a51c5541e5e3dd65c1f2e8a0223260c38833` |
| `G14R_HOTFIX_RC` | `9c2141a00abad8210736d78e32d2fd6e633bff86` |
| `G14R_PR` | [#191](https://github.com/leandrosouza2204-a11y/Aruka/pull/191) · `MERGED` em 13/12/2026 às 19h44, São Paulo |
| `G14R_CI` | [PR 49150088467](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49150088467) · `PASS` em `e93efb4bbcfaac98d70d203e6b9c10f728932931`. [Main 49174315204](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49174315204) · `PASS` em `e23d0cd239cca9beb2ac2ad50b79cd3dcecce539` |
| `G14R_MERGE_SHA` | `e23d0cd239cca9beb2ac2ad50b79cd3dcecce539` |
| `G14R_DEPLOYMENT` | `dpl_8uVprh2YRatz4eR96nzkrbBXbUrZ` · `READY` · [domínio oficial](https://www.aruka.com.br/) serve `/assets/index-D5bGPSyq.js` |
| `G14R_PRODUCTION_SMOKE` | `PASS` · navegador emulado com conta sintética, autenticação, dois campos, visibilidade em Light e Dark, Cancelar, Definir, Salvar, persistência, sessão e check-in |
| `QUALIFICATION_CHECKPOINT` | Checkpoint documental desta requalificação. G9 preservado em `b2cc1fe141f85551d865632a1a20c46a519879a3`, candidato anterior `2afe435d1bae26fd4a3af391f21a0bc5a9814727` |
| `CURRENT_HEAD` | Worktree G14.R.1 baseado em `e23d0cd`. Checkpoints anteriores preservados em `07cc887` e `597fd95` |
| `BRANCH` | `fix/smart-notifications-time-picker-consistency`, worktree `.dashboard-qa/smart-notifications-time-picker-consistency` |
| `WORKTREE_STATUS` | Limpo na entrada e após os checkpoints. Conferir com `git status --short --branch` |
| `PR_NUMBER` | [#190](https://github.com/leandrosouza2204-a11y/Aruka/pull/190) · `MERGED` |
| `CI_STATUS` | PR `49130120083` · `PASS` no head `ff8aac7`. CI pós-merge `49131869271` · `PASS` em `45ce047` |
| `MERGE_SHA` | `45ce0473727d4ecf789a936d57d5cc84b59e2008` |
| `DEPLOYMENT_ID` | Vercel `dpl_i31JFnRT5BWrJMinpYtSofm9bVhG` e GitHub `8515320365`. Baseline para recuperação `dpl_uxa2uhYBijpQ9PknxLyjE2TFa3xF` |
| `DEPLOYMENT_STATUS` | `READY` no domínio oficial, bundle `/assets/index-BMuXWG0o.js` |
| `REMOTE_MIGRATION_COUNT` | 58 em produção, até `20261213151914`. QA tem 59 com a baseline exclusiva |
| `REMOTE_MIGRATION_STATUS` | `PASS` · 12 aplicadas e catálogo integral conferido |
| `REMOTE_SCHEMA_STATUS` | `PASS` · oito tabelas, 29 funções e configuração pontual padrão falso |
| `REMOTE_SECURITY_STATUS` | `PASS` · RLS, grants, anonimato, Auth/PostgREST sintéticos, integridade e advisors |
| `BACKUP_STATUS` | `CREATED_AND_INTEGRITY_VERIFIED` às 01h14 de 13/12/2026, São Paulo. Schemas `public` e `private`, catálogo com 46 versões e manifesto em pasta local restrita |
| `RESTORE_REHEARSAL_STATUS` | `NOT_TESTED` |
| `DRY_RUN_STATUS` | `PASS` · 12 previstas, 12 listadas, zero fora do inventário. O operador autorizou posteriormente a 12ª migration |
| `PRODUCTION_SMOKE` | `PASS` em navegador com conta sintética · sessão, rotas, Central, preferências, check-in, tema, contexto e worker |
| `PWA_SINGLE_CLIENT_UPGRADE` | `FAIL` no QA local |
| `PWA_MULTI_CLIENT_UPGRADE` | `FAIL_INTERMITTENT` no QA local |
| `PWA_ROOT_CAUSE` | `UNRESOLVED` |
| `PWA_RECOVERY_LOCAL` | `PASS_LOCAL` em dois ensaios |
| `PWA_PHYSICAL_DESKTOP` | `PASS` · 14/14 verificações por relato do operador |
| `PWA_PHYSICAL_ANDROID` | `PASS` funcional · evidência descrita pelo operador como gravação física e confirmação complementar |
| `PWA_RECOVERY_PHYSICAL` | Reabertura normal `PASS` em desktop e Android. Recuperação de travamento não foi necessária |
| `PWA_SESSION_PHYSICAL` | `PASS` em desktop e Android |
| `PWA_THEME_PHYSICAL` | `PASS` em desktop e Android |
| `PWA_DEEP_LINK_PHYSICAL` | `PASS` em desktop e Android |
| `G14.R` | `PUBLISHED_AWAITING_FINAL_ACCEPTANCE` · 26 medições e 12 capturas verificadas. Smoke de produção aprovado |
| `G14R_VISUAL_CORRECTION` | `PASS` · operador confirmou nas gravações de Android e Chrome Desktop |
| `G14R_CANCELLATION` | `PASS` · operador confirmou Cancelar sem alteração |
| `G14R_DESIGN_REFINEMENT` | `REQUESTED_BY_OPERATOR` · adotar os seletores de hora e minuto da Agenda |
| `G14R_FINAL_ACCEPTANCE` | `PENDING` · persistência e sessão físicas aguardam G14.R.1 |
| `G14.R.1` | `IN_PROGRESS` · QA dirigido aprovado, seis capturas e 12 medições. Publicação e aceitação física pendentes |
| `SQL_SCHEDULER_STATUS` | `INACTIVE` |
| `SCHEDULER_MODE` | `DISABLED` |
| `SCHEDULER_JOB_COUNT` | 0 jobs da missão |
| `HOSTED_EDGE_STATUS` | `NOT_DEPLOYED` para `smart-notifications-push` |
| `VAPID_CONFIGURATION_STATUS` | `NOT_CONFIGURED_FOR_MISSION` |
| `VAULT_CONFIGURATION_STATUS` | `NOT_CONFIGURED_FOR_MISSION`. Ambas as entradas esperadas ausentes |
| `DESKTOP_WEB_PUSH` | `NOT_TESTED` para entrega hospedada e validação física |
| `ANDROID_WEB_PUSH` | `NOT_TESTED` |
| `IOS_WEB_PUSH` | `NOT_TESTED` |
| `WEB_PUSH_TRANSPORT_STATUS` | `DISABLED`. Inscrição local `PASS_LOCAL`. Entrega real `NOT_TESTED` |
| `CLEANUP_STATUS` | Contas e fixtures dos smokes removidas. Consulta após G14.R confirmou zero contas sintéticas do hotfix. Cleanup final aguarda ativação e observação |
| `MAIN_SYNC_STATUS` | `REMOTE_MERGED` em `e23d0cd`. Sincronização final do checkout local pendente |
| `ADDITIONAL_RECURRING_COST` | `BRL_0` |
| `WHATSAPP_INTEGRATION` | `DEFERRED` · `WHATSAPP_BUSINESS_API = DEFERRED` |
| `EVIDENCE_REFERENCES` | [G14.R.1](reports/smart-notifications/g14r1-quiet-hours.md) · [G14.R](reports/smart-notifications/g14r-quiet-hours.md) · [Publicação](reports/smart-notifications/production-rollout.md) · [Preflight](reports/smart-notifications/publication-preflight.md) |
| `OPERATOR_ACTION_REQUIRED` | Após publicação, validar no PWA Android as listas nativas de Início e Fim em Light e Dark, salvamento, persistência e sessão após atualizar |
| `NEXT_EXACT_ACTION` | Publicar o candidato validado por PR e CI, verificar o deploy e o smoke autenticado e solicitar a validação Android antes de ativar o scheduler SQL |

## G9 — aceitação condicionada e verificação final

- A retomada partiu de `44001fb`, em `feat/aruka-smart-notifications`, com worktree limpo. Os checkpoints `f33fd80`, `1f12b16` e `44001fb` e as 58 migrations foram preservados. As referências locais `main` e `origin/main` apontam para `35cfe790`. A stack isolada segue saudável.
- O operador aceitou condicionalmente o risco do upgrade automático em uma e duas abas, com a recuperação e o restante do QA final como condições. `PWA_SINGLE_CLIENT_UPGRADE = FAIL`, `PWA_MULTI_CLIENT_UPGRADE = FAIL_INTERMITTENT`, `PWA_ROOT_CAUSE = UNRESOLVED`.
- O conceito da Central de `42ad0b6` e as preferências da Agenda continuam aprovados. O checkpoint de produto `2afe435d1bae26fd4a3af391f21a0bc5a9814727` compacta o acompanhamento nas duas telas e aplica os tokens Dark do painel de aluno. Renderização, toque, teclado, salvamento, confirmação, cancelamento, remoção, sincronização e navegação contextual passaram. Build Vite, ESLint dirigido e `git diff --check` passaram. As 18 capturas e seus hashes estão em `reports/smart-notifications/screenshots/g9-final/inventory.json`.
- `PWA_RECOVERY_ASSISTED = PASS_LOCAL`. Dois ensaios dirigidos usaram o mesmo build de QA, entrada `index-DJTdPloB.js`. Na transição do baseline, a recuperação manual passou com a interface antiga. Entre builds do candidato, a nova orientação apareceu e a mesma recuperação passou. Cada reabertura preservou sessão, tema e deep link, ativou o controlador do candidato e carregou um documento. A validação física da atualização é obrigatória antes da ativação do scheduler.
- `G9 = PASS_WITH_ACCEPTED_PWA_RISK`, `G10 = PREPARED_LOCAL`, `RC_LOCAL_QUALIFICATION = READY_WITH_ACCEPTED_PWA_RISK` e `MISSION_STATUS = AWAITING_RELEASE_AUTHORIZATION`. Próxima ação depende de autorização explícita da janela de publicação. `RELEASE_AUTHORIZATION = NOT_AUTHORIZED`, `REMOTE_QUALIFICATION = NOT_TESTED`, `PHYSICAL_VALIDATION = NOT_TESTED`, `WHATSAPP_INTEGRATION = DEFERRED` e `ADDITIONAL_RECURRING_COST = BRL_0`.
- `WEB_PUSH_PROVIDER_SUBSCRIPTION = PASS_LOCAL`. `WEB_PUSH_PROVIDER_DELIVERY`, `WEB_PUSH_EDGE_RUNTIME` e `WEB_PUSH_PHYSICAL_DEVICE = NOT_TESTED`. Os hashes Git das 11 migrations da missão, os hashes do build, o working tree e o plano posterior estão consolidados no [inventário G9](reports/smart-notifications/g9-evidence.md). Conferir `git status --short --branch` e `git rev-parse HEAD` para o checkpoint documental deste encerramento.

## Checkpoint anterior — decisão de risco do PWA

- `MISSION_STATUS = CONTINUE_REQUIRED`, `REASON = OPERATOR_DECISION_PENDING`, `CURRENT_GATE = G9`. G0–G7 qualificadas no escopo local; `G6.R_VISUAL_APPROVAL = APPROVED` para o conceito de `42ad0b6`. G8 parcial, G9 parcial pelo upgrade automático e G10 pendente. `RC_LOCAL_QUALIFICATION = RISK_DECISION_REQUIRED`.
- Retomada em `42ad0b6` na branch `feat/aruka-smart-notifications`, com worktree limpo. `main` e a referência local `origin/main` apontam para `35cfe790`. O Postgres isolado estava saudável com 57 migrations até `20261209184619`, e Auth, PostgREST e Storage ativos. Espaço em C: 16,14 GiB.
- Preservar os rastreamentos aprovados e as reproduções anteriores de PWA. O primeiro ensaio dirigido usa `ServiceWorkerRegistration.update()` para eliminar o comando de atualização específico de DevTools. Nenhuma mudança de stack, recurso remoto ou custo recorrente foi realizada.
- O checkpoint `f33fd80` contém acompanhamento pontual e unidades da Agenda. A CLI oficial aplicou somente `20261212153002_smart_monitoring_schedules.sql` na stack verificada, com 58 versões. Auth/PostgREST, ciclo SQL em transação revertida, testes Node, Deno, Chrome e 17 casos de paridade financeira passaram. Job recorrente desagendado. As capturas finais estão em `reports/smart-notifications/qualification-visual.md`.
- O checkpoint `1f12b16` contém a recuperação assistida. No build final, dois ensaios com duas abas reproduziram a espera e um passou. Os ensaios com uma aba falharam em Chrome headless e gráfico. Recuperação assistida, sessão, tema e deep link passaram. Inscrição Web Push sintética no Chrome gráfico e revogação confirmadas. Entrega pelo provedor, runtime hospedado e validação física permanecem `NOT_TESTED`.
- A decisão de risco do PWA foi solicitada ao operador após duas tentativas dirigidas. Próxima ação: registrar essa decisão e usar a classificação individual em `reports/smart-notifications/pwa-upgrade.md`. Se a decisão exigir correção, investigar o estado de trabalho do controlador anterior em lugar de repetir a matriz. Sem decisão, o RC fica pendente. Se for necessário repetir a recuperação, executar `node tests/smart-notifications/browser-smoke.mjs --pwa-recovery --native-update --trace-label=assisted-recheck` no QA isolado.
- `RELEASE_AUTHORIZATION = NOT_AUTHORIZED`, `REMOTE_QUALIFICATION = NOT_TESTED`, `PHYSICAL_VALIDATION = NOT_TESTED`, `WHATSAPP_INTEGRATION = DEFERRED` e `ADDITIONAL_RECURRING_COST = BRL_0`. O plano posterior está em `reports/smart-notifications/release-readiness.md`.

## Retomada de 12/12/2026

- MISSION_STATUS = CONTINUE_REQUIRED. REASON = OPERATOR_DECISION_PENDING. CURRENT_GATE = G5. G0–G4 e G6–G7 = PASS no escopo local. G5 = PARTIAL, G6.R_VISUAL_APPROVAL = PENDING_OPERATOR, G8 = PARTIAL, G9 = PARTIAL e G10 = PENDING.
- Worktree `.dashboard-qa/smart-notifications`, branch `feat/aruka-smart-notifications`. Checkpoints da retomada: `733968a` (PWA), `c1356dd` (parcelas), `bf35a18` (transporte e qualificação de push), `7ef1446` (refinamento visual) e `9e0e244` (QA e propostas). O upgrade de `35cfe790` para o candidato teve ensaios de sucesso em duas abas e reproduziu falha intermitente na repetição. O Chrome recebeu `SKIP_WAITING` no worker candidato, mas a ativação ficou pendente. Fechar as duas abas e abrir uma nova no mesmo perfil recuperou a Central e preservou sessão e tema. O listener recebeu um Push emulado em ensaio anterior. Evidências em `reports/smart-notifications/pwa-upgrade.md`.
- Stack sintética `aruka-smart-notifications-qa` ativa e saudável, com Postgres, Auth e PostgREST em 127.0.0.1:46422, :46425 e :46426. A cadeia local chegou a 57 versões com `20261209184619`, checkpoint `c1356dd`. Os 17 casos de paridade com Financeiro e a regressão Auth/PostgREST passaram. Pagamento e renovação invalidaram a entrega antes do envio e preservaram o histórico. Job temporário do scheduler desagendado. Espaço livre medido em C: 17,82 GiB.
- Evidência visual de G6.R submetida ao operador em `reports/smart-notifications/visual-refinement.md`, com antes/depois, Light/Dark e 18 medições sem excesso horizontal. A Central passou em abertura limpa, upgrade, paginação, contador, filtros, leitura em lote e individual, adiamento, dispensa, ação contextual, preferências, erro, recuperação e foco. Build Vite, ESLint integral e dirigido, testes Node e `git diff --check` passaram.
- `reports/smart-notifications/web-push-qualification.md` distingue persistência, criptografia e service worker verificados localmente. A inscrição pelo provedor segue INCONCLUSIVE. Entrega real, Edge hospedado e dispositivo físico seguem NOT_TESTED. DNS e TLS com endereço fixado foram verificados no Deno local. O prazo do transporte passou a abranger a espera por DNS e o HTTPS.
- A proposta `reports/smart-notifications/monitoring-proposal.md` foi submetida para aprovação. Próxima ação independente: auditar o trabalho em andamento no worker anterior durante a confirmação em duas abas, comparar com navegador fora do CDP e demonstrar o upgrade automático de forma estável. Após decisão do operador, implementar as datas pontuais e repetir o QA integrado. A aprovação visual e a qualificação externa continuam exigindo suas evidências. Confirmar `git status --short` e `git log -6 --oneline` ao retomar.
- ADDITIONAL_RECURRING_COST = BRL_0. PRODUCTION_ACTIVATION = NOT_AUTHORIZED. WHATSAPP_INTEGRATION = DEFERRED.

## Checkpoint anterior — fluxo funcional e QA local

- MISSION_STATUS = CONTINUE_REQUIRED. REASON = SESSION_BOUNDARY. CURRENT_GATE = G5. G0, G1, G2, G3, G4, G6 e G7 = PASS no escopo local. G5 parcial, G8 em validação, G9 parcial, G10 pendente. PRODUCTION_ACTIVATION = NOT_AUTHORIZED. WHATSAPP_INTEGRATION = DEFERRED.
- Checkpoints preservados b578a5c e 5dfddd4. Novos checkpoints 60a05a2 (persistência e Agenda), bb6bb07 (scheduler, contratos, check-ins e links) e af2e240 (central, preferências e transporte). O commit que contém esta seção registra o estado atual. Confirmar HEAD e status reais com Git ao retomar.
- Stack sintética aruka-smart-notifications-qa ativa, isolada em 127.0.0.1 nas portas 46422, 46425 e 46426. 56 versões aplicadas e conferidas, até 20261209155301. O job temporário do scheduler foi desagendado após duas verificações de execução. Nenhum outro job ou stack foi alterado.
- Implementação local gera lembretes da Agenda, vencimentos do contrato ativo, encerramentos automáticos já registrados e check-ins configurados por profissional. A central lê registros persistidos, com contador, paginação, leitura, adiamento, dispensa, filtros e links internos. Preferências, inscrições, entregas e retentativas são persistidas.
- A checagem de alvo de push é restrita a provedores suportados, conexão por IPv4 público resolvido e fixado, TLS e ausência de redirecionamentos. A tela bloqueada mostra texto genérico. O transporte e o service worker foram exercitados por testes locais e sinais sintéticos. A inscrição real no provedor não respondeu no prazo no Chrome headless. Entrega pelo provedor e qualificação do Edge hospedado permanecem pendentes. O ensaio em Chrome de atualização 35cfe790 para o build atual confirmou o aviso, mas a recarga preservou o HTML antigo e o aplicativo não montou. Reproduzido também ao reabrir no mesmo perfil de QA.
- Atraso de parcela e cobrança dependem de levar a projeção existente de Financeiro ao servidor com a mesma regra de competência, preservando a revalidação em mudanças de pagamento e renovação. Não inferir atraso do vencimento contratual. Treino apresenta data de conclusão/última revisão e Avaliações registram atendimento efetivo. Faltam fontes explícitas de agendamento futuro para esses eventos.
- Testes, capturas e hashes estão em reports/smart-notifications. CUSTO adicional contratado = R$ 0,00. Nenhum push real, publicação, alteração remota ou WhatsApp.
- Próxima ação executável: aproveitar a função financeira canônica em uma projeção confiável de parcelas e revalidar com fixtures de pagamento e renovação. Qualificar o runtime Edge e a entrega em perfil sintético compatível, diagnosticar a recarga PWA com node tests/smart-notifications/browser-smoke.mjs --pwa-upgrade e consolidar G9/G10 apenas com as evidências correspondentes.

## Histórico preservado

- MISSION_STATUS: CONTINUE_REQUIRED
- REASON: SESSION_BOUNDARY
- Gate atual: G0, auditoria e viabilidade em andamento.
- Gates concluídos: nenhum.
- Branch: feat/aruka-smart-notifications
- HEAD inicial: 35cfe790d6015c6bffb693a2a37edb37f0e3d032 (origin/main local; remoto não atualizado nesta sessão).
- Worktree: .dashboard-qa/smart-notifications. Diretório principal permanece na branch feat/agenda-professional-evolution, HEAD 789538fb, com alteração preexistente no estado da missão Agenda; não alterar nem apagar.
- Arquivos desta missão: este estado, docs/missions/aruka-smart-notifications.md e reports/smart-notifications/g0-audit.md.
- Decisões e evidências parciais: ver os dois documentos acima. Nenhum componente funcional, migration ou scheduler criado ou ativado.
- QA: inspeção estática e consultas Supabase somente leitura. Lint, build, RLS, testes funcionais, PWA e dispositivos: NOT_TESTED.
- Ambiente: organização Supabase Free; projeto aruka ativo; HML inativo. pg_cron e pg_net instalados no projeto ativo. Docker indisponível ao processo por acesso negado; nenhuma imagem baixada. Não se determinou uso mensal ou folga da organização.
- Riscos: limites de recursos compartilhados, scheduler e push sem viabilidade financeira comprovada, testes de segurança ainda não executados. Nenhuma produção alterada.
- Autorizações pendentes: publicação, migrations remotas, ativação de scheduler/push e envio a dispositivos reais. Nenhuma delas é necessária para continuar a auditoria e implementação local.
- Próxima ação executável: concluir G0 verificando utilização e capacidade real, QA isolado, contratos dos dados e documentação oficial; concluir contrato G1 antes de persistência. Revalidar git status e HEAD ao retomar. Prosseguir pelos gates independentes sem presumir push disponível.
- Custo recorrente adicional contratado: R$ 0,00.

## Continuação 2026-12-09

- Git fetch concluído: origin/main = HEAD = 35cfe790d6015c6bffb693a2a37edb37f0e3d032; nenhuma divergência.
- G0 permanece em andamento; evidências adicionais e classificações em reports/smart-notifications/g0-audit.md. Consumo agregado requer operador; isso não impede trabalho local.
- Docker operacional fora do sandbox; duas stacks anteriores de QA estão paradas e preservadas. Isolamento e dados não foram verificados; nenhum serviço foi iniciado.
- Implementação local independente: src/features/notifications/timeRules.js e teste correspondente; três testes PASS. Não há integração, persistência, migration, scheduler ou push funcional.
- G1 não concluído; avançar com auditoria de contratos e política de ativação antes da persistência. Em seguida validar QA isolado preservando evidências, implementar gates subsequentes e verificar capacidade antes de ativação remota.
- Arquivos alterados nesta continuação: estado, documentação da missão, relatório G0, timeRules.js e timeRules.test.js. Sem commit.
- Serviços iniciados: nenhum. Autorizações de publicação e envio real continuam pendentes. Custo adicional contratado: R$ 0,00.

## Continuação consolidada — progresso local

- MISSION_STATUS=CONTINUE_REQUIRED; REASON=SESSION_BOUNDARY. Nenhum release candidate; produção não autorizada.
- HEAD=35cfe790d6015c6bffb693a2a37edb37f0e3d032; branch feat/aruka-smart-notifications; arquivos abaixo não commitados. origin/main não foi atualizado novamente nesta sessão.
- Evidência de uso do operador incorporada ao G0: FREE_PLAN_VERIFIED=PASS; PROJECT_USAGE_VERIFIED=PASS; ORGANIZATION_USAGE_VERIFIED=PASS; CURRENT_QUOTA_HEADROOM=PASS para o período informado, com proveniência explícita. Revalidar antes da ativação.
- G0 parcialmente concluído: auditoria funcional e isolamento Auth/PostgREST permanecem pendentes; não se declara gate concluído. G1 tem contrato inicial em docs/missions/aruka-smart-notifications.md, ainda com dependências de finanças, retenção e transporte. Gate atual G2 em andamento em paralelo; nenhum gate formalmente concluído.
- Criada pela CLI migration candidata local supabase/migrations/20261209130522_smart_notifications_foundation.sql, SHA256 E66DB2112E31A4B6906C3020A9E7994A76A28B6F5BC02FE82A1E26A1FAFA36BB. Contém notificações, preferências e jobs privados; não contém inscrições, entregas, scheduler ou processamento. Nenhuma migration aplicada ao remoto.
- QA SQL: PASS para criação da migration e testes sintéticos de isolamento de leitura, atualização própria, proibição de inserção arbitrária, troca de proprietário e acesso anônimo, usando Postgres 17 sem rede e auth.uid simulado. NÃO comprova Auth/PostgREST reais nem todas as políticas. Scripts de evidência reports/smart-notifications/qa-bootstrap.sql e qa-security.sql.
- Container criado nesta missão aruka-smart-notifications-sql-qa, imagem postgres:17 já existente, sem rede, parado e preservado; nenhuma stack anterior foi alterada. Ambiente QA completo com Auth/PostgREST ainda INCONCLUSIVE.
- Implementação independente: src/features/notifications/agendaRules.js e agendaRules.test.js; testes puramente funcionais, ainda sem integração ou geração real. Regras temporais anteriores preservadas. `node --test src/features/notifications/*.test.js`: 6 PASS; ESLint dirigido em src/features/notifications: PASS; git diff --check: PASS para alterações rastreadas (arquivos novos ainda não rastreados). Build e QA integrado: NOT_TESTED.
- Próximo passo: completar G0/G1 e projetar inscrições e entregas seguras, implementar motor transacional com idempotência e revalidação de Agenda, testar com stack Auth/PostgREST isolada. Depois central, preferências, fontes financeiras comprovadas, push e regressões. Avaliar migration e decisões de retenção antes de qualquer release. Confirmar segurança de deep links e proteção de endpoint na integração.
- Funcionalidades não implementadas: central, preferências UI, scheduler, processador, eventos persistentes, financeiro, acompanhamento e push. Não há evidências visuais. Custo recorrente adicional contratado R$ 0,00; nenhuma alteração de plano, publicação ou integração WhatsApp.

## Estado atual consolidado — retomada operacional

- MISSION_STATUS=CONTINUE_REQUIRED; REASON=SESSION_BOUNDARY. CURRENT_GATE=G0; G0=IN_PROGRESS; G1=IN_PROGRESS; G2=IN_PROGRESS; gates concluídos: nenhum. G2 tem implementação parcial em paralelo, não corresponde a aprovação do gate.
- Branch feat/aruka-smart-notifications; baseline 35cfe790d6015c6bffb693a2a37edb37f0e3d032. Consultar `git log -1` para HEAD do checkpoint e `git status` ao retomar.
- Migration candidata local revisada: supabase/migrations/20261209130522_smart_notifications_foundation.sql; SHA256 48F0CF788873592824D53CF77EDF0C6E43026C633D8D3828A71DACFD740A56C0. Não foi aplicada remotamente. Aplica predicado de perfil ativo usado pela Agenda (admin ou user beta/assinante), restringe caminhos à ocorrência da Agenda, restringe JSON de regras ao objeto vazio até definir esquema, e controla timestamps de estado e atualização no servidor. Inscrições, entregas, adiamento e motor não foram implementados. O grant de timestamp de leitura permite limpar o estado; validar transições finais no contrato antes de RC.
- QA SQL PASS em banco novo smart_revision no container isolado sem rede aruka-smart-notifications-sql-qa, com auth.uid e perfis simulados: dois profissionais, aluno, anônimo, isolamento, inserção falsificada, troca de dono, caminho inválido, JSON inválido e timestamps. NÃO é teste Auth/PostgREST real; grants reais de perfis e cadeia completa também precisam ser verificados. Container parado e preservado, nenhum serviço remoto alterado.
- QA: seis testes puros PASS e ESLint dirigido PASS. Build, Auth/PostgREST, segurança integrada, push e visual NOT_TESTED. Evidências SQL em reports/smart-notifications/qa-*.sql.
- Espaço em C: aproximadamente 22,3 GB livres. Stacks Agenda QA existentes paradas; portas e volumes dedicados inspecionados, mas origem completa e preservação ainda não comprovadas. Nenhuma stack existente foi alterada.
- NEXT_ACTION: montar QA independente Auth/PostgREST com imagens locais, comprovar cadeia e credenciais sintéticas; completar G0/G1, inscrições e entregas seguras, implementar motor transacional e teste vertical da Agenda. Revalidar o predicado de perfis com RLS real. Analisar validação SSRF antes de criar transporte; não persistir uma solução incompleta como pronta.
- Sem publicação, merge, push de branch, migration remota, ativação ou envio real. Custo adicional contratado: R$ 0,00. Evidências de capacidade do operador permanecem válidas para o período informado; revalidar antes de produção.

## QA Auth/PostgREST independente — retomada operacional

- Checkpoint parcial da fundação: b578a5cf4f28d5a5750a61eda2fb66797e738b84. A nova stack `aruka-smart-notifications-qa` usa rede/volume próprios, imagens oficiais já em cache e portas loopback 46422 (Postgres), 46425 (Auth), 46426 (PostgREST); Storage também iniciado. Os quatro containers permanecem ativos. Stacks anteriores preservadas. Arquivo de inicialização: tests/smart-notifications/start-isolated-qa.ps1.
- Migração inicial de referência e cadeia local aplicadas somente ao banco isolado; histórico comparado com arquivos: 48 versões até 20261209130522. A mensagem genérica da CLI “Connecting to remote database” refere-se ao argumento de URL, validado no script como 127.0.0.1:46422, não ao ambiente remoto.
- QA_AUTH_POSTGREST=PASS para cadastro Auth sintético, leitura da própria notificação por dois profissionais, rejeição de preferência para aluno, rejeição anônima e rejeição de criação pelo cliente. Executável tests/smart-notifications/auth-postgrest.mjs; dados gerados são sintéticos e permanecem no volume QA. Primeira execução detectou expectativa errada de HTTP 401, corrigida para aceitar 401 ou 403; repetição PASS. Outras políticas e casos integrados continuam pendentes.
- CURRENT_GATE=G0; G0, G1 e G2 permanecem IN_PROGRESS. Local readiness ainda depende de completar a auditoria e os contratos; produção não autorizada. MISSION_STATUS=CONTINUE_REQUIRED, REASON=SESSION_BOUNDARY.
- NEXT_ACTION: expandir testes Auth/PostgREST de atualização de leitura, timestamps e isolamento aluno, concluir G0/G1; implementar inscrições e entregas com proteção de endpoint, processador transacional, concorrência e integração Agenda. Nenhum gate formalmente concluído. Sem implementação de central ou Web Push, sem evidências visuais.
