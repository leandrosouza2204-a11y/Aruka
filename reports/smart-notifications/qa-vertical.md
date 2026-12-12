# Evidências da primeira entrega interna

- Preflight em 09/12/2026 confirmou os checkpoints b578a5c e 5dfddd4, a stack existente e aproximadamente 22,3 GB livres.
- Somente as duas novas migrations foram aplicadas ao destino verificado 127.0.0.1:46422. Histórico conferido com 50 versões. A validação de limite de tamanho do endpoint foi ajustada em QA no mesmo schema que o arquivo candidato.
- `node tests/smart-notifications/auth-postgrest.mjs` passou em Auth e PostgREST reais. Exercitou dois profissionais, aluno e cliente anônimo, atualização própria e cruzada, proteção do proprietário, inserção e exclusão indevidas, controle de timestamp, preferência inválida, link inválido, tabelas privadas, associação e revogação de inscrição, e exclusão legítima pelo Auth com cascatas.
- A ocorrência foi criada pela RPC publicada da Agenda. O teste executou descoberta, reserva, revalidação, materialização e consulta da notificação pelo destinatário. Uma conexão manteve uma reserva aberta enquanto outra obteve somente os trabalhos restantes. Foram exercitados replay, rollback, recuperação de lease, token anterior, classificação pendente, tipo inelegível, expiração e invalidação por cancelamento, confirmação, reagendamento e preferência.
- Inscrições sintéticas produziram registros de entrega e a revogação os cancelou. A prova cobre persistência do canal. Teste de requisição ao serviço de push e exibição pelo navegador permanece pendente.
- Seis testes unitários e lint dirigido passaram. O build Vite gerou o service worker com a estratégia `generateSW`.

## Continuação do QA funcional

- Catálogo local com 56 versões conferidas. O job aruka-smart-notifications executou com status succeeded no pg_cron da stack sintética e foi desagendado após verificação. O job de produção permanece fora da execução local.
- O teste de contratos qualificou antecedência, chegada ao vencimento e invalidação da renovação. O check-in exige agendamento explícito e gera uma notificação por data, com isolamento dos alunos. Encerramento automático usa o evento registrado e o estado atual do aluno.
- O Chrome sintético exercitou a central, 23 registros, paginação de 20, preferências, erro de consulta e recuperação, Escape, foco, sidebar recolhida e o agendamento de check-in. Consulte screenshots/matrix.json e as capturas Light/Dark em 390 e 1366 px.
- Transições de entrega verificadas com status sintéticos 201, 410 e 503 e com lease inválido. O Deno gerou payload criptografado usando chaves VAPID locais, rejeitou endereços fora dos provedores e validou a autenticação do worker. Status aceito pelo transporte é distinto de leitura. Entrega via provedor, navegador em dispositivo físico e runtime Edge hospedado permanecem NOT_TESTED.

- Regressões dirigidas: 64 testes Node PASS nos módulos afetados e auxiliares de PWA e tema. Deno: 3 testes PASS e checagem do entry point. ESLint e build PASS. Auth/PostgREST: PASS no cenário completo com 56 migrations, incluindo contrato configurável, check-in, encerramento, deep links, exclusão legítima e estados da fila.
- Chrome: injeção de evento Push pelo DevTools atingiu o service worker efetivamente registrado e exibiu a mensagem genérica. O ensaio de inscrição Web Push no perfil sintético atingiu o limite de 10 segundos. Nenhuma inscrição real foi confirmada e nenhum envio de provedor foi efetuado.

- O ensaio de upgrade com o baseline 35cfe790 encontrou o aviso e confirmou a ação nativa. Depois da recarga e de uma nova abertura da rota no mesmo perfil, o Chrome ainda mostrou o HTML com o script do baseline e a aplicação sem a montagem do tema. Reprodução com a opção --pwa-upgrade do teste de navegador. Classificação FAIL no cenário local ensaiado. Abertura limpa do novo build e evento Push emulado passaram separadamente.
- Checkpoint af2e240 contém a implementação da central e transporte. A matriz e as capturas correspondem à execução de abertura limpa com fixtures sintéticas, com 18 medições e excesso horizontal de zero no painel.

## Retomada de 12/12/2026

- Os primeiros ensaios com `733968a` passaram do baseline `35cfe790` para o candidato, com controllerchange em duas abas, recarga automática, novo bundle, sessão e tema preservados, navegação offline pelo precache, deep link online e Push emulado. A abertura limpa passou. Em repetições posteriores, o pedido de ativação voltou a ficar pendente. Upgrade automático classificado como `FAIL` intermitente. Consulte [relatório do PWA](pwa-upgrade.md) e [rastreamento do primeiro sucesso](pwa-upgrade-trace.json).
- O Postgres isolado confirmou 57 versões até `20261209184619`. A regressão Auth/PostgREST passou com Agenda, financeiro, check-in, concorrência, idempotência, revogação, expiração e exclusão legítima por Auth. O job temporário do scheduler tem duas execuções de sucesso registradas anteriormente e permanece desagendado.
- `c1356dd` inclui a projeção de parcelas e 17 casos de paridade com Financeiro. Os testes com Postgres real incluem competência, pagamentos legados, centavos, intervalos, vencimento de fim de mês, renovação e isolamento entre dois profissionais. Pagamento e renovação tornaram o aviso inelegível antes da entrega, preservaram o histórico e cancelaram a entrega pendente.
- A Central passou com 25 registros sintéticos, 23 inicialmente não lidos, duas páginas, filtro por categoria, leitura individual e em lote, adiamento, dispensa, preferências, link contextual, recuperação de erro, Escape, contenção e retorno de foco. Veja [evidências visuais](visual-refinement.md).
- Testes e checagem local do Deno passaram. A [qualificação de Web Push](web-push-qualification.md) registra as etapas aprovadas, inconclusivas e pendentes. A definição das datas opcionais de treino e avaliação aguarda decisão sobre a [proposta de acompanhamento](monitoring-proposal.md).

## Qualificação final posterior ao checkpoint 42ad0b6

| Verificação | Resultado local |
| --- | --- |
| Acompanhamento Auth/PostgREST | PASS. Dois proprietários, cliente anônimo e perfil de aluno, limites de data, criação concorrente, edição com versão, remoção, histórico, fuso e exclusão de conta |
| Scheduler e banco | PASS. 58 versões verificadas e ciclo completo em transação revertida. Preferência desativada suprimiu alertas. A geração interna permaneceu funcional com Web Push desativado, sem acrescentar fila de entrega |
| Financeiro | PASS. 17 casos de paridade passaram na cadeia atual |
| Central, Agenda e detalhes do aluno | PASS no Chrome. Botões, paginação, filtros, contador, estados, persistência, edição e deep link. [Evidências novas](qualification-visual.md) |
| Testes Node | PASS. 31 testes dirigidos de notificações, PWA e navegação de alunos |
| Testes Deno locais | PASS. Três testes de transporte e autenticação do worker |
| Build Vite | PASS. Os ensaios compilaram o candidato com as credenciais sintéticas e confirmaram a montagem |
| ESLint e diff | PASS. Lint integral e `git diff --check` |
| PWA | PASS da recuperação assistida. FAIL do upgrade automático com uma aba em modo headless e gráfico. FAIL intermitente em duas abas no build final. [Resultados individuais](pwa-upgrade.md) |
| Web Push | PASS de inscrição e revogação no Chrome gráfico e Push emulado. A entrega pelo provedor, Edge hospedado e dispositivos instalados permanecem NOT_TESTED. [Qualificação](web-push-qualification.md) |

O primeiro teste de invalidar entregas usou uma inscrição que o próprio roteiro anterior havia revogado. Com inscrição específica, Auth/PostgREST confirmou que alteração e remoção tornam a entrega inelegível e cancelada, mantendo exatamente o histórico original. Um reset transitório de conexão foi isolado ao harness e a execução com conexões independentes passou.

## G9 — candidato com aceitação condicionada

| Exercitado nesta sessão | Resultado |
| --- | --- |
| Central e acompanhamento no Chrome | PASS. Light e Dark, 320, 390 e 1366 px. Central aprovada preservada, sem overflow horizontal. |
| Fluxo de acompanhamento | PASS. Salvamento nas preferências, destino contextual, estado compartilhado, nome e foco das ações, alvo de 44 px, cancelamento e confirmação da remoção. |
| Recuperação do PWA em A e B | PASS. O mesmo build final foi servido pelo novo controlador, reabriu a Central e preservou sessão e tema. |
| Build Vite, ESLint dirigido e `git diff --check` | PASS. |

As 58 migrations foram conferidas no catálogo atual. Auth/PostgREST, ciclo SQL, paridade financeira com 17 casos, 31 testes Node, três testes Deno e inscrição/revogação gráfica são resultados reaproveitados do checkpoint anterior. Os resultados de upgrade automático continuam registrados como `FAIL` e `FAIL_INTERMITTENT`. A decisão de risco não altera a classificação desses ensaios. [Inventário G9](g9-evidence.md)
