# Preflight de publicação — 13/12/2026

## G10.1 a G10.3 — candidato, evidência e destino

| Verificação | Resultado |
| --- | --- |
| Candidato e checkpoint documental | `2afe435d1bae26fd4a3af391f21a0bc5a9814727` é ancestral de `b2cc1fe141f85551d865632a1a20c46a519879a3`. Diferença vazia entre ambos em `src`, `public`, `supabase`, `vite.config.js`, `package*.json` e `.github`. `git diff --check` passou |
| Evidência reaproveitada | [G9](g9-evidence.md) e [upgrade do PWA](pwa-upgrade.md). Upgrade automático com uma aba `FAIL` e com duas abas `FAIL_INTERMITTENT`. Dois ensaios de recuperação assistida `PASS_LOCAL`, com sessão, tema e deep link. Inscrição local de Web Push aprovada. Validação física, Edge hospedado e entrega real pendentes |
| GitHub | `leandrosouza2204-a11y/Aruka`. `git ls-remote` confirmou `main` em `35cfe790d6015c6bffb693a2a37edb37f0e3d032`, de acordo com as referências locais. Branch da missão ausente no remoto e PR inexistente |
| Hospedagem | Vercel `leandrosouzafitness/aruka`, plano Hobby. Integração GitHub aponta para o mesmo repositório e usa `main` como branch de produção. Build Vite com Node 22 |
| Produção atual | Deployment `dpl_uxa2uhYBijpQ9PknxLyjE2TFa3xF` em `READY`, alvo `production`, SHA `35cfe790d6015c6bffb693a2a37edb37f0e3d032`. Deployment GitHub `8397935441` com sucesso. [Domínio ativo](https://www.aruka.com.br/) respondeu HTTP 200 após redirecionamento do domínio raiz |
| Destino Supabase | Projeto `aruka`, ref `vrizeuhuhvtvbrmtvdik`, organização Free `ztjgxtihdeeajbpfxlra`. Ativo e saudável, Postgres 17.6 em `us-east-2`. A referência encontrada nos assets públicos de produção corresponde ao projeto |
| Jobs e extensão | `pg_cron`, `pg_net` e `supabase_vault` presentes. Um job ativo preexistente, `processar-encerramentos-automaticos-dry-run-diario`. Zero jobs `aruka-smart-notifications` e zero tabelas da missão no destino |
| Edge e Vault | As duas funções hospedadas são `processar-encerramentos-automaticos` e `student-access-invite`. `smart-notifications-push` e as duas entradas de Vault correspondentes estão ausentes. O runtime do transporte aguarda teste hospedado |
| QA isolado | Stack saudável, 58 versões registradas e 15,18 GiB livres em C: na checagem. As evidências de G9 continuam válidas para o candidato |
| Ferramentas | GitHub CLI e Vercel CLI 54.9.1 autenticados. Supabase CLI oficial 2.120.0 recuperado do cache local. Ajuda de `link`, `db dump`, `migration list` e `db push` conferida. Vínculo local no worktree da missão confirmado em `vrizeuhuhvtvbrmtvdik` |

### Histórico e inventário das migrations

O catálogo remoto do Supabase e a contagem direta em `supabase_migrations.schema_migrations` retornaram 46 versões. A comparação com `35cfe790:supabase/migrations` encontrou as mesmas 46 versões, de `20260728030000` a `20261206151840`, sem versões exclusivas em nenhum lado. A diferença em relação às 47 do roteiro é documental. A versão `20260716090000_baseline_aruka_v1` vem de `supabase/reference-baselines` e é registrada pela [inicialização isolada de QA](../../tests/smart-notifications/start-isolated-qa.ps1).

O candidato tem 57 migrations em `supabase/migrations`. O delta é de 11, todos com SHA-256 dos blobs igual ao [inventário autorizado](migrations.git.sha256). O dry-run oficial confirmou esse conjunto.

| Versão | Commit de origem |
| --- | --- |
| `20261209130522` | `b578a5c` |
| `20261209151438` | `60a05a2` |
| `20261209151440` | `60a05a2` |
| `20261209152527` | `bb6bb07` |
| `20261209152957` | `bb6bb07` |
| `20261209153505` | `bb6bb07` |
| `20261209154454` | `bb6bb07` |
| `20261209154608` | `bb6bb07` |
| `20261209155301` | `af2e240` |
| `20261209184619` | `c1356dd` |
| `20261212153002` | `f33fd80` |

## G10.4 — uso, cotas e custo

**Supabase.** `SUPABASE_FREE_PLAN = PASS` · `SUPABASE_CURRENT_USAGE = VERIFIED_OPERATOR_EVIDENCE` · `SUPABASE_QUOTA_HEADROOM = PASS` · `SUPABASE_ADDITIONAL_COST = BRL_0`. Evidência visual fornecida pelo operador em 13/12/2026. Painel **All projects**, ciclo de 04/12/2026 a 04/01/2027. Segundo o operador, o painel indicava as cotas Free dentro dos limites. Os valores vêm dessa evidência.

| Métrica | Uso / cota | Folga |
| --- | --- | --- |
| Database Size | 0,034 / 0,5 GB | 0,466 GB |
| Log Ingestion | 0,011 / 1 GB | 0,989 GB |
| Egress | 0,012 / 5 GB | 4,988 GB |
| Storage Size | 0,002 / 1 GB | 0,998 GB |
| Monthly Active Users | 9 / 50.000 | 49.991 |
| Edge Function Invocations | 9 / 500.000 | 499.991 |
| Cached Egress | 0 / 5 GB | 5 GB |
| Monthly Active Third-Party Users | 0 / 50.000 | 50.000 |
| Realtime Concurrent Peak Connections | 0 / 200 | 200 |
| Realtime Messages | 0 / 2.000.000 | 2.000.000 |
| Log Query | 0 / 100 GB | 100 GB |

A consulta operacional anterior mediu 18.500.755 bytes com `pg_database_size` e 2.113.714 bytes em metadados de oito objetos em produção. O catálogo mostrou um job ativo. O Supabase recomenda até oito jobs simultâneos e até dez minutos por execução de Cron. O worker Edge Free tem limite de 150 s. A carga e a duração dos jobs da missão serão medidas na ativação controlada.

**Vercel.** Evidência visual fornecida pelo operador em 13/12/2026, plano Hobby, **All Projects**, últimos 30 dias. O painel indicava margem nas cotas exibidas. `VERCEL_NETWORK_HEADROOM = PASS` · `VERCEL_CDN_HEADROOM = PASS` · `VERCEL_ADDITIONAL_COST = BRL_0`.

| Métrica | Uso / cota | Folga |
| --- | --- | --- |
| Fast Data Transfer | aprox. 503 MB / 100 GB | aprox. 99,5 GB |
| Fast Origin Transfer | 0 B / 10 GB | 10 GB |
| CDN Requests | 10.633 / 1.000.000 | 989.367 |
| CDN Request CPU Duration | 2 s / 1 h | 59 min 58 s |
| Private Data Transfer e PrivateLink Data Transfer | 0 B em cada | Cota não informada |
| Microfrontends Routing e ISR Reads | 0 em cada | Cota não informada |

**Conferência dirigida de build.** `VERCEL_BUILD_HEADROOM = PASS_TARGETED_CHECK` · `VERCEL_TECHNICAL_CAPACITY = PASS_WITH_BUILD_CHECK`. A API oficial listou 39 deployments em 30 dias, nenhum em andamento e zero nas últimas 24 horas até 01h09 de 13/12 em São Paulo, confirmando a evidência anterior. O baseline ficou `READY` 23,444 s após `buildingAt`. Com o limite de 45 min por deployment, 39 deployments correspondem a até 1.755 min considerando um build por deployment, uma referência ante os 6.000 min documentados para Hobby. As taxas observadas estão abaixo dos limites de 100 deployments por dia e um build concorrente. O endpoint mede deployments e estado. A captura e a API consultada não medem os minutos efetivamente consumidos.

Fontes oficiais [Uso no Supabase](https://supabase.com/docs/guides/platform/manage-your-usage) · [Preços do Supabase](https://supabase.com/pricing) · [Egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress) · [Limites de Edge](https://supabase.com/docs/guides/functions/limits) · [Cron](https://supabase.com/docs/guides/cron) · [Changelog do Supabase](https://supabase.com/changelog) · [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Limites da Vercel](https://vercel.com/docs/limits).

**`PROJECTED_USAGE`.** Em intervalos de cinco minutos, o scheduler tem 12 execuções por hora, 288 ao dia e 8.928 em 31 dias. O modo SQL gera zero invocações Edge. A projeção de uma por ciclo soma 8.928 invocações, ou 8.937 com as nove já observadas, cerca de 1,79% da cota. Retries, lotes, dispositivos, egress, logs, crescimento do banco e duração dos jobs ficam sujeitos à medição operacional. Mantêm-se os limites de processamento, idempotência, retenção, revalidação e intervalo aprovados.

**Condição contratual no checkpoint G10.** `VERCEL_COMMERCIAL_ELIGIBILITY = UNRESOLVED` era a classificação anterior. A política da Vercel restringe Hobby a uso pessoal ou não comercial. A publicação ficou retida internamente naquele checkpoint. Em G10.R, o operador decidiu manter o uso para gerenciamento próprio e removeu a retenção interna, com elegibilidade contratual ainda sem verificação. [Termos de Serviço, seção 4](https://vercel.com/legal/terms#4-hobby-plan) · [Política de uso da Vercel](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage) · [G10.R](g10r-scope-qualification.md).

## G10.5 — backup protegido e verificado

- O lote cria oito tabelas da missão, funções e RPCs, com índices, RLS, policies, triggers e grants próprios. Os `ALTER TABLE` recaem sobre tabelas criadas pelo lote. Agenda, contratos, parcelas, acompanhamento, alunos, perfis e `auth.users` são dependências de leitura ou integridade referencial. A revisão dos comandos de nível superior encontrou zero DML sobre dados históricos, zero chamadas de agendamento e zero disparos de transporte no lote.
- A CLI Supabase 2.120.0, vinculada ao projeto `aruka` (`vrizeuhuhvtvbrmtvdik`), executou `db dump --linked --schema public,private`. O arquivo de schema foi gravado em 13/12/2026 às 01h11min54s (São Paulo). A verificação às 01h14min14s confirmou leitura UTF-8, SHA-256, ACL restrita, 39 declarações de tabelas em `public`, 92 de funções (oito em `private`), 19 triggers, 81 policies, 220 grants e referências ao schema gerenciado de Auth. O backup é de schema e metadados, sem linhas de negócio ou de Auth.
- `migration list --linked` confirmou as 46 versões de produção na ordem da baseline. O manifesto associa o backup ao deployment Vercel `dpl_uxa2uhYBijpQ9PknxLyjE2TFa3xF`, deployment GitHub `8397935441` e commit `35cfe790`. A pasta `%LOCALAPPDATA%\ArukaReleaseBackups\smart-notifications-20261213-011117` está fora do repositório, com acesso do usuário local e de SYSTEM.
- Em falha, conservar o deployment anterior e o scheduler inativo antes do merge. Após publicação, o procedimento prevê retorno ao deployment confirmado e desativação exclusiva do job da missão, se ele já estiver ativo. A cadeia aditiva e o histórico permanecem no banco. Uma reversão de schema exige avaliação do delta e ensaio com fixtures sintéticas em QA. Restauração de produção exige autorização específica. [Procedimento de recuperação](release-readiness.md).

| Artefato no diretório protegido | Tamanho (bytes) | SHA-256 |
| --- | ---: | --- |
| `public-private.schema.sql` | 380.646 | `468DC886639F57332073686CEA74610A90DBE5C020E7E4F1BEC968EC3F228EA0` |
| `remote-migration-catalog.csv` | 3.350 | `69D92D5999BEF841C854A89DBCA67DEB7D46F6A7F991FDED17953BA3C9AB9D2D` |
| `manifest.json` | 2.083 | `37E6F7D558746E9A26AB42CACA34AAFD217577FF8162EE664123D5288B180D2D` |

`BACKUP_CREATED = YES` · `BACKUP_INTEGRITY_VERIFIED = YES` · `RESTORE_PROCEDURE_PREPARED = YES` · `RESTORE_REHEARSAL = NOT_TESTED`.

## G10.6 — dry-run oficial

Após verificar o backup, conferi novamente o SHA-256 de cada blob do RC e seu conteúdo no worktree, tolerando somente a conversão local de fins de linha. A CLI 2.120.0 executou `db push --linked --dry-run --skip-vault` no vínculo confirmado. A saída listou exatamente as 11 migrations autorizadas, na ordem do inventário, incluindo `20261212153002`. A verificação da lista foi registrada às 01h15 de 13/12/2026 (São Paulo) no arquivo protegido `dry-run.verified.json`, SHA-256 `098B8970D45927310882B596FEE07A7A711A3B2A14A2952396C3F26D79B61BA0`.

`DRY_RUN_EXPECTED_MIGRATIONS = 11` · `DRY_RUN_ACTUAL_MIGRATIONS = 11` · `DRY_RUN_UNEXPECTED_MIGRATIONS = 0`. A consulta posterior confirmou 46 versões registradas, última `20261206151840`, schema da Central ausente, zero jobs da missão e zero entradas de Vault da missão. A expectativa pós-aplicação permanece 57 em produção. O catálogo de QA preservado contém 58.

O operador removeu a retenção interna registrada no G10 e aceitou o risco contratual ao manter a Vercel Hobby para gerenciamento próprio. `VERCEL_COMMERCIAL_ELIGIBILITY = UNVERIFIED`. A conferência incremental preservou o backup, a baseline `35cfe790` e as 46 versões de produção. O dry-run do novo candidato listou as 11 migrations originais e a adicional, cuja aplicação segue sujeita a autorização específica. [G10.R](g10r-scope-qualification.md)
