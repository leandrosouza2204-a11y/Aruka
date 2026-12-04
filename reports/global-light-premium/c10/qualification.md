# C10 — homologação integrada

Baseline local: `main` em `3ca0cbdcece445ff31eb9ecf58d2fde062a9d395`; candidata C09 em `fad827c2ed010afdbc204a808445b1e4c1bb31de`, nove commits à frente e nenhum atrás. O C09 foi aprovado visualmente pelo operador. O diff entre esses commits não inclui schema, migrações, manifesto de dependências ou lockfile.

## Matriz de evidências reutilizadas

Os arquivos históricos preservam estados da época; aprovações e checkpoints posteriores constam no execution state. Testes reutilizados não são somados novamente.

| Ciclo | Checkpoint | Módulos | Resultado e evidência | Limitações / necessidade de reteste |
| --- | --- | --- | --- | --- |
| C00–C01 | `50b388d` | Foundation e Dashboard | PASS dirigido, [resultados](../screenshots/c00-c01/results.json) | Estados e Dark representativos; persistência não auditada. Smoke integrado apropriado. |
| C02 | `cea9758` | Navegação | PASS dirigido, [resultados](../screenshots/c02/results.json) | Navegação inferior, foco e histórico amostrados; dispositivos físicos não validados. |
| C03 | `786c9f4` | Alunos e Agenda | PASS_WITH_LIMITATIONS, [resultados](../screenshots/c03/results.json) | 110 testes anteriores reutilizados; sem escrita de negócio ou dispositivos físicos. |
| C04 | `87e1115` | Treinos e Exercícios | PASS_WITH_LIMITATIONS, [resultados](../screenshots/c04/results.json) | 108 testes anteriores, com execuções sobrepostas não somadas. Sem gravação, upload remoto ou finalização real do assistente. FUNC-NAV-001 era pendência histórica e foi resolvido no C05. |
| C05 | `1f9b82e` | Avaliações, Contato e correção de navegação | PASS_WITH_LIMITATIONS, [resultados](../screenshots/c05/results.json) | Sem persistência ou envio externo; gráficos preenchidos de avaliações não demonstrados. |
| C06 | `8b53701` | Financeiro | PASS_WITH_LIMITATIONS, [resultados](../screenshots/c06/results.json) | 13 testes dirigidos anteriores; sem escrita financeira; 4+1 em 1280 e rolagem intermediária registrados para revisão integrada. |
| C07 | `706fcd5` | Gestão e Planos | PASS_WITH_LIMITATIONS, [resultados](../screenshots/c07/results.json) | Sem escrita de negócio; correção da medição React documentada. |
| C08 | `30d4033` | Administração e Logs | PASS_WITH_LIMITATIONS, [resultados](../screenshots/c08/results.json) | Fixture interceptada não comprova sessão admin real, equivalência de permissões nem filtros reais. |
| C09 | `fad827c` | Autenticação e segurança | PASS_WITH_LIMITATIONS, [resultados](../screenshots/c09/results.json) | 33 testes anteriores e sete execuções afetadas reutilizados, com sobreposição; sem recuperação E2E, convite válido, troca real de senha, expiração real ou reabertura PWA. |

## Classificação de pendências

* OPERATOR_VALIDATION_REQUIRED: sessão administrativa real, ações e filtros de logs; a fixture do C08 não autentica um administrador nem valida políticas reais.
* OPERATOR_VALIDATION_REQUIRED: PWA real e sessão após reabertura; recuperação, primeiro acesso e troca de senha somente com conta sintética e ambiente comprovadamente isolado ou procedimento seguro autorizado.
* NON_BLOCKING_LIMITATION: dispositivos físicos, teclado virtual e safe areas físicas não foram testados; iOS é NOT_VALIDATED.
* NON_BLOCKING_LIMITATION: ausência de auditoria WCAG integral e de matriz cartesiana de estados; cobertura é dirigida.
* POST_RELEASE_BACKLOG: FUNC-DASH-001 e FUNC-AVAL-001 previamente documentados, desde que a revisão de impacto não identifique falha crítica. O estado vazio e o gráfico preenchido não demonstrado não devem ser confundidos com regressão comprovada.
* RELEASE_BLOCKER: nenhum defeito crítico confirmado até o momento; a qualificação do candidato ainda depende dos gates pendentes e não é presumida.

## Verificações novas

* Smoke integrado: dez rotas profissionais abriram em Light e Dark com a conta sintética local, sem overflow horizontal do documento a 1440 px. No Dashboard, nove larguras de 320 a 1920 px não apresentaram overflow; os cinco itens mobile apareceram após carregar o perfil. O reload direto de Treinos passou e Mais ficou ativo. Os resultados estão em [integrated-results.json](integrated-results.json). A amostra não cobre todos os modais ou interações entre registros.
* Jornadas por cliques: Dashboard → Agenda/Alunos; detalhes de Alunos → Treinos/Avaliações/Financeiro com contexto de aluno; Financeiro → Gestão; retorno do navegador. [Resultados](journey-results.json). Fluxos contratuais com persistência não foram executados.
* 26 testes dirigidos de parcelas, pagamentos contratuais, Dashboard financeiro e utilitários PWA passaram; mais oito testes de URLs contextuais de alunos e destinos/indicadores do Dashboard passaram. São 34 execuções nesta etapa, sem somá-las aos testes históricos. Eles não demonstram persistência ou operações financeiras no backend.
* Financeiro com sidebar expandida em 1280/1366/1440: cinco indicadores equivalentes entre temas, valores sem corte e documento sem overflow. A distribuição Light em 1280 permanece 4+1; a tabela rolou internamente quando necessário. Em Dark a distribuição em 1280 foi 3+2. A disposição é observação visual não bloqueante, sujeita à avaliação do operador; [medidas](finance-results.json). As medidas não substituem teste físico de trackpad.
* Lint e build passaram. O build produziu manifesto standalone e service worker; o manifesto foi encontrado no preview de produção ([resultado](pwa-results.json)). No servidor de desenvolvimento não havia worker registrado. A tentativa inicial de exigir worker na página de login do preview falhou: a inspeção do código mostrou que o registro é montado na área profissional autenticada, não nessa página. O build inspecionado aponta para Supabase remoto; não foi autenticado nem utilizado para escritas e o preview de produção foi encerrado. Registro autenticado, instalação, reabertura e sessão PWA continuam NOT_VALIDATED.
* Inspeção nominal do diff não encontrou arquivo de credencial, migração, dependência ou build versionado. Uma varredura de arquivos textuais alterados por padrões selecionados de chave privada, AWS e Supabase não encontrou correspondências; não é auditoria exaustiva de conteúdo sensível.

## Candidato e checkpoint

O código de produto testado corresponde ao commit `fad827c2ed010afdbc204a808445b1e4c1bb31de`; o trabalho C10 acrescenta documentação e roteiros de QA e corrige texto do índice C09, ainda sem commit. O checkpoint final de homologação depende de execução manual, pois a tentativa de staging anterior neste ambiente foi negada e não deve ser repetida sem mudança de condição. Até conhecer o hash final, o release candidate está `PENDING_CHECKPOINT`, sem aprovação de publicação. Lint, build e `git diff --check` passaram; alterações posteriores exigem validação proporcional.

## Procedimento do operador

Antes da publicação: abrir o preview local em `http://127.0.0.1:5181`, conferir navegação, Light/Dark e, se houver conta sintética autorizada, sessão administrativa e filtros. Testar instalação/reabertura da PWA no dispositivo disponível sem alterar senha real. Fluxos de convite e recuperação requerem infraestrutura e contas sintéticas comprovadamente isoladas; caso indisponíveis, manter NOT_VALIDATED. Não repetir todos os testes automatizados.

## Publicação e rollback — planejamento, sem autorização de execução

Após aprovação explícita de um commit exato, atualizar a leitura do estado remoto de main e do diff, abrir PR, acompanhar CI e revisar conflitos sem rebase ou merge automático. Confirmar se o merge aciona deploy automático antes de realizá-lo. Após merge e deploy autorizados, registrar versão e validar login, sessão, PWA, temas, navegação e módulos essenciais, além de administração somente com conta autorizada. Para regressão crítica, acionar o procedimento existente de rollback da hospedagem ou um revert revisado do commit responsável; confirmar versão e repetir smoke. Não contratar infraestrutura, alterar DNS ou provisionar serviços.
