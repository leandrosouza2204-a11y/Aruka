# G0 — auditoria parcial (2026-12-09)

## Baseline

O diretório principal está em 789538fb, anterior ao origin/main local, com alteração preexistente. A missão usa worktree próprio em 35cfe790, branch feat/aruka-smart-notifications. A referência origin/main é local; não foi feito fetch e não prova estado atual remoto. A migration Agenda 20261206151840 existe no baseline.

## Infraestrutura observada

React/Vite usa vite-plugin-pwa com Workbox gerado, registro controlado por PwaExperienceManager e atualização prompt. A aplicação usa Supabase Auth e rotas protegidas, incluindo ProfessionalRoute. Existe operação SQL anterior para pg_cron/pg_net e Edge Function, mas sua existência não prova job ativo. Supabase informa projeto aruka ACTIVE_HEALTHY, HML INACTIVE, organização Free e extensões pg_cron, pg_net e Vault instaladas no projeto ativo. Não houve escrita remota.

Financeiro distingue vencimento de parcela em pagamentosService; treinosService expõe data_fim e data_revisao, mas sua semântica de expiração precisa ser verificada antes de gerar eventos. Não presumir avaliações programadas ou pagamentos em atraso a partir de campos isolados.

## Viabilidade preliminar

Supabase documenta 500.000 invocações Edge Functions incluídas no Free e 5 GB mensais de egress não cacheado por organização. Limites compartilhados não são capacidade disponível: uso atual e políticas efetivas ainda não foram apurados. Uma execução a cada 5 minutos gera aproximadamente 8.640 invocações em 30 dias, antes de retries ou outros consumidores; a cada minuto, 43.200. Armazenamento, tráfego e processamento dependem do volume de eventos e retenção e ainda não foram estimados. A existência de cron não garante operação sem custos ou sem restrições. Nenhum provedor foi contratado.

Web Push usa Push API e service worker; requer permissão explícita e suporte do navegador. No iOS/iPadOS, a documentação WebKit descreve suporte para web apps adicionadas à tela inicial a partir de 16.4, com pedido disparado por interação do usuário. Android e desktop exigem verificação de navegador, permissão e ambiente; não há teste físico. VAPID e segurança de entrega ainda requerem auditoria; não afirmar viabilidade completa.

Fontes: https://supabase.com/docs/guides/functions/pricing ; https://supabase.com/docs/guides/platform/manage-your-usage/egress ; https://supabase.com/docs/guides/cron ; https://developer.mozilla.org/en-US/docs/Web/API/Push_API ; https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ ; https://supabase.com/changelog.md

## Pendências

Auditar modelo de profissionais, fontes exatas de eventos e deep links, jobs existentes e uso/cotas efetivas. Validar disponibilidade de QA isolado sem custos e sem tocar produção. Consultar documentação oficial adicional de VAPID, notificações e segurança. Confirmar política de ativação inicial e estimar armazenamento, tráfego e crescimento. G0 permanece aberto; viabilidade de scheduler e push é INCONCLUSIVE.

## Continuação — 2026-12-09

- Fetch origin concluído; HEAD e origin/main coincidem em 35cfe790 (0 à frente, 0 atrás).
- Docker Desktop 4.100.1 / engine 29.9.3 ativo, contexto desktop-linux. No sandbox: config e named pipe negados e contexto aparente default; diagnóstico autorizado fora do sandbox confirmou acesso. Não é evidência de engine desligado nem de erro permanente de permissão do usuário.
- Existem duas stacks Agenda QA paradas (aruka-agenda-qa e aruka-agenda-qa-final), com imagens Postgres, Auth e PostgREST já presentes e volumes dedicados; também existe stack ConsultoriaFitness ativa. Nenhum container foi iniciado ou alterado. Origem, dados sintéticos e compatibilidade das stacks paradas ainda precisam ser comprovados antes de reutilização. QA_ENVIRONMENT=INCONCLUSIVE.
- Consulta somente leitura de cron.job: um job ativo `processar-encerramentos-automaticos-dry-run-diario`, `0 6 * * *`; sem outros jobs listados. Edge Functions ativas: processar-encerramentos-automaticos e student-access-invite. Não se consultou valores Vault.
- Agenda: ocorrência em agenda_compromissos com profissional_id, inicio, fim e status; participantes em agenda_participantes; confirmação tem autor/origem/data; agenda_eventos registra transições e reagendamento. Deep link existente `/agenda?compromisso=<id>`. Identidade e atualização requerem validação detalhada antes de jobs.
- Financeiro: pagamentosService distingue vencimento da parcela, vencimento anterior e novo e renovação; não há evidência suficiente para inferir cobrança em aberto a partir de registro de pagamento. Avaliações têm data_avaliacao mas programação futura ainda não comprovada. Treinos exibem data_revisao como última revisão, portanto não assumir que é vencimento. Check-in periódico ainda sem fonte confirmada.
- Proposta: um scheduler global a cada cinco minutos gera 288 execuções/dia, 8.640 em 30 dias ou 8.928 em 31; se cada execução chamar uma função uma vez, 1,728% de 500.000 invocações mensais, além do uso existente e retries. SQL cron, pg_net, invocação, tentativa e entrega são operações diferentes. Geração IN_APP no banco e execução externa somente para push são candidatas, ainda não implementadas.
- USAGE_VERIFICATION=OPERATOR_REQUIRED: consultar no Supabase Dashboard da organização, **Billing → Usage**, o ciclo atual e histórico de Edge Function invocations, database size, egress/cache egress, Realtime, storage e logs, além de limites e restrições; consultar métricas de compute/banco no painel do projeto. Anotar uso agregado, cota e margem de cada métrica. O conector disponível não expôs consumo agregado. A ativação exige confirmação de margem, além de autorização específica.
- Estimativa ilustrativa (não consumo real): 20 alunos/profissional, 4 eventos/aluno/mês, 2 dispositivos/profissional, 90 dias de retenção, 1 KiB por evento persistido incluindo índices (hipótese a medir). Para 10/50/100 profissionais: 800/4.000/8.000 eventos/mês; 2.400/12.000/24.000 eventos retidos ≈ 2,34/11,72/23,44 MiB, respectivamente; 20/100/200 dispositivos. Com uma entrega por evento e dispositivo por profissional, 1.600/8.000/16.000 tentativas/mês sem retries. A hipótese não mede WAL, overhead real, armazenamento de inscrição, tráfego ou CPU; egress depende do payload e consultas. Uso atual é desconhecido. Esses números não garantem custo zero.
- INFRASTRUCTURE_AUDIT=INCONCLUSIVE; DOMAIN_CONTRACT_AUDIT=INCONCLUSIVE; QA_ENVIRONMENT=INCONCLUSIVE; SCHEDULER_FEASIBILITY=INCONCLUSIVE; WEB_PUSH_FEASIBILITY=INCONCLUSIVE; FREE_TIER_CAPACITY=OPERATOR_REQUIRED; COST_ESTIMATION=INCONCLUSIVE. G0 permanece aberto; G1 ainda precisa de identidade versionada, retenção, preferências e RLS detalhados antes de migrations.

## Evidência de capacidade fornecida pelo operador — 04/12/2026 a 04/01/2027

Painel All projects, organização Free: database 0,034/0,5 GB; egress 0,011/5 GB; cached egress 0/5 GB; storage 0,002/1 GB; MAU 9/50.000; invocações 6/500.000; log ingestion 0,01/1 GB; log query 0/100 GB; pico Realtime 0/200; mensagens Realtime 0/2.000.000; MAU terceiros 0/50.000. Operador informa que o painel não indicava ultrapassagem. Valores são relato do operador; imagens não estão no workspace desta sessão e não foram inspecionadas diretamente. FREE_PLAN_VERIFIED=PASS (consulta anterior ao conector); PROJECT_USAGE_VERIFIED=PASS e ORGANIZATION_USAGE_VERIFIED=PASS (evidência relatada pelo operador); CURRENT_QUOTA_HEADROOM=PASS para o instante informado, não benchmark. Revalidar para produção.

8.928 ciclos em 31 dias correspondem a 1,7856% de 500.000 se cada ciclo invocar uma função uma vez, sem retries ou outras funções. A invocação só quando houver entrega elegível é uma proposta; não há ativação. A liberação para desenvolvimento local é distinta da liberação de produção, que segue não autorizada. QA_ENVIRONMENT permanece INCONCLUSIVE até comprovar isolamento e dados do banco escolhido.

## Revisão operacional

A checagem de papel no frontend não garante autorização de dados: a migration candidata passou a adotar o predicado da Agenda sobre public.perfis. O predicado smart_management_current_user_is_professional existente é diferente e não representa integralmente o contrato da Agenda. O teste local com perfil simulado não prova grants ou RLS reais de perfis. Infraestrutura QA independente com Auth/PostgREST ainda pendente. Disco C: 22.331.068.416 bytes livres no preflight; containers de Agenda parados com rede e volumes próprios, preservados.

## Ambiente local independente

Stack `aruka-smart-notifications-qa`: rede e volume próprios; Postgres/Auth/PostgREST ligados apenas ao loopback. Aplicadas localmente 48 migrations incluindo a candidata, com histórico conferido. Signup Auth e isolamento PostgREST com dois profissionais sintéticos, negação de aluno/anônimo e negação de inserção pelo cliente passaram. Isso não cobre todos os cenários RLS nem valida desempenho, envio real ou produção. Containers continuam ativos para a retomada; nenhuma stack anterior foi modificada.

## Fechamento da auditoria local

G0 = PASS no escopo local. A stack de Auth/PostgREST existente foi confirmada saudável, com o destino isolado e o papel profissional exercitado por sessão real. A Agenda fornece ocorrência, estados, transições e histórico de reagendamento. Os contratos assinados têm identidade, vencimento e status em aluno_contratos. Pagamentos de parcelas passam pela conciliação existente em contractPayments.js, com casos de quitação ambígua e alteração somente na projeção do aluno. A implementação deve partir do contrato ativo, sem inferir parcelas não pagas por ausência isolada de lançamento. A revisão de treino registra histórico, e programação de avaliação ou de check-in precisa de uma fonte explícita. O PWA usa Workbox generateSW com atualização por confirmação. As evidências Free continuam vinculadas ao período registrado. QA de Web Push e autorização de produção pertencem a gates posteriores.
