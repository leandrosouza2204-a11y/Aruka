# Publicação controlada — 13/12/2026

## G11 — PR e CI

O [PR #190](https://github.com/leandrosouza2204-a11y/Aruka/pull/190) integrou o candidato funcional `b6a1a51c5541e5e3dd65c1f2e8a0223260c38833`. O check obrigatório [validation](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49130120083) concluiu com sucesso às 13h01min58s em São Paulo, no head `ff8aac771b0f9c84553da0265c498b4914496720`. A referência de merge usada no teste, `6b2378403dc6276360d497b0c96d9d4baa2bebd3`, tem a mesma árvore. A correção do CI preservou os SQL versionados e os checks obrigatórios. A branch da missão teve zero deployments de Preview em seu head. [Histórico de qualificação do candidato e do CI](g10r-scope-qualification.md)

## G12 — aplicação e qualificação remota

O operador autorizou a 12ª migration `20261213151914` e confirmou disponibilidade após o CI. Antes da aplicação, foram reconferidos a integridade do backup e do dry-run protegido, o vínculo `vrizeuhuhvtvbrmtvdik`, o catálogo exato de 46 migrations e o deployment anterior `dpl_uxa2uhYBijpQ9PknxLyjE2TFa3xF` em `35cfe790`.

A CLI 2.120.0 executou `db push --linked --skip-vault --yes` entre 13h02min37s e 13h03min14s em São Paulo, com exit code zero. Aplicou os 12 arquivos na ordem do [inventário autorizado](migrations.g10r.git.sha256). O catálogo de produção confirmou exatamente 58 versões, até `20261213151914`. A baseline sintética permaneceu exclusiva do QA.

- Oito tabelas com RLS e 29 funções da missão conferidas. As sete policies públicas vinculam acesso à sessão. A Data API recusou os quatro recursos da missão ao papel anônimo e o schema privado ao cliente público.
- Verificações SQL em transações somente leitura com duas identidades sintéticas verificaram a execução como `authenticated` e escopo do JWT. O catálogo confirmou ausência de troca de proprietário, exclusão por cliente e execução pública de funções privadas. As cinco RPCs de inscrição e processamento mantêm os papéis previstos. Nenhuma função privilegiada da missão foi encontrada com search path aberto.
- Impressões digitais agregadas de Agenda, contratos, pagamentos, alunos e eventos de acompanhamento permaneceram idênticas. Os três avisos de segurança do Supabase já existiam antes da aplicação.
- Sem job, entrada de Vault, execução do ciclo, notificações ou entregas da missão após aplicar. `point_reminders_enabled` tem padrão falso. Com o schema atualizado, o frontend anterior ainda serviu as rotas de início, Agenda, Financeiro e Alunos com HTTP 200. A qualificação local do G10.R cobre as regressões autenticadas das mesmas áreas.

## G13 — merge e deployment

A integração normal do PR gerou `45ce0473727d4ecf789a936d57d5cc84b59e2008` às 13h06min06s em São Paulo. A Vercel reportou o deployment `dpl_i31JFnRT5BWrJMinpYtSofm9bVhG` em `READY` vinculado a esse SHA e ao domínio oficial. Deployment GitHub `8515320365`. O CI adicional da `main` também concluiu com sucesso no mesmo SHA. [Produção Aruka](https://www.aruka.com.br/) · [CI pós-merge](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49131869271)

O domínio respondeu com o bundle `/assets/index-BMuXWG0o.js`, SHA-256 `7f1d7a0278d546607b34fb9ffda0c30d35f8bf55aa29bc79e5d564b9ed031900`. Manifesto PWA e service worker retornaram HTTP 200. SHA-256 do worker `effdd90fa9b1eb291afa813d1a91ab630736d42574832f70ead22e9bba24b598`. A inspeção de seis scripts públicos confirmou o ref Supabase esperado e ausência de chaves privilegiadas.

### Smoke autenticado

Duas contas sintéticas confirmaram isolamento real em Auth e PostgREST, com leitura própria e zero leituras cruzadas. No Chrome, o bundle publicado passou em login, sessão após recarga, Dashboard, rotas de Agenda, Financeiro e Alunos, contador, leitura individual e em lote, filtro vazio, adiamento, dispensa, preferências e check-in. A abertura contextual de Alunos, a ausência dos dois controles pausados, Mobile Light/Dark e a instalação do service worker no perfil novo passaram. O erro recuperável da interface foi exercitado no QA local anterior. O primeiro ensaio de produção parou no filtro vazio. O segundo corrigiu o UTF-8 na entrada do harness e esperou os controles ficarem habilitados. Todas as asserções e a limpeza foram registradas antes de encerrar a execução que permanecia aberta.

As contas sintéticas de ambos os ensaios foram excluídas. A consulta posterior mostrou zero contas, alunos e notificações do smoke, zero jobs da missão, zero ciclos e zero entregas. A geração recorrente aguarda o G14 físico. O Web Push permanece desativado.

O deployment anterior segue identificado no [plano de recuperação](release-readiness.md). Backup de schema e catálogo verificado, restauração sem ensaio. Custo recorrente adicional de R$ 0,00.

## G14 — PWA físico

- **Desktop.** O operador relatou 14/14 verificações aprovadas. A atualização automática, sessão, tema, reabertura e deep link passaram. O operador confirmou ausência de loop e perda de dados. A gravação ficou indisponível por acesso remoto.
- **Android.** O operador relatou aviso, aceitação da atualização, acesso à nova versão, sessão, tema, Central, preferências, check-in, rotas, reabertura e deep link aprovados. Travamentos, loop e perda de dados ficaram em `NONE_REPORTED`. O relato faz referência à gravação física e à confirmação complementar. O anexo de retomada acessível contém a descrição textual da evidência.

`G14_FUNCTIONAL_VALIDATION = PASS` e `G14_VISUAL_VALIDATION = CORRECTION_REQUIRED`. O operador relatou corte do botão Definir no seletor de horário de silêncio do Android nos campos Início e Fim, com 22:00 e 08:00. O G9 local permanece com upgrade automático `FAIL` em um cliente, `FAIL_INTERMITTENT` em dois, causa `UNRESOLVED` e recuperação assistida `PASS_LOCAL`. G14.R registra a correção antes da ativação.
