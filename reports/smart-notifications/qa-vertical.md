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
