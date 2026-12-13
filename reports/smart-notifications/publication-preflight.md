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
| Ferramentas | GitHub CLI autenticado. Vercel CLI 54.9.1 autenticado. Supabase CLI 2.120.0 autenticado para a API de gestão. A ajuda dessa versão inclui `db dump --linked` e `db push --linked --dry-run`. O vínculo de banco para a CLI no worktree da missão será configurado no G10.5 |

### Histórico e inventário das migrations

O catálogo remoto do Supabase e a contagem direta em `supabase_migrations.schema_migrations` retornaram 46 versões. A comparação com `35cfe790:supabase/migrations` encontrou as mesmas 46 versões, de `20260728030000` a `20261206151840`, sem versões exclusivas em nenhum lado. A diferença em relação às 47 do roteiro é documental. A versão `20260716090000_baseline_aruka_v1` vem de `supabase/reference-baselines` e é registrada pela [inicialização isolada de QA](../../tests/smart-notifications/start-isolated-qa.ps1).

O candidato tem 57 arquivos em `supabase/migrations`. O delta estático é de 11, todos com SHA-256 dos blobs igual ao [inventário autorizado](migrations.git.sha256). O dry-run da CLI ainda está pendente.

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

**`FREE_PLAN_VERIFICATION = PASS` para os planos. `CURRENT_USAGE = PARTIAL` e `AVAILABLE_HEADROOM = UNVERIFIED` para o consumo agregado do período atual. `ADDITIONAL_RECURRING_COST = BRL_0`.**

| Métrica | Referência atual | Evidência disponível |
| --- | --- | --- |
| Banco Supabase | 500 MB por projeto no Free | `pg_database_size` retornou 18.500.755 bytes para produção. Falta a leitura do painel |
| Storage | 1 GB no Free | Metadados de 8 objetos totalizaram 2.113.714 bytes em produção. Falta o total da organização |
| Edge e invocações | 500.000 invocações em Free e duração máxima de 150 s por worker | Duas funções preexistentes. Total atual de invocações pendente |
| Egress Supabase | 5 GB sem cache e 5 GB com cache | Totais atuais da organização pendentes |
| Cron | Recomendação do Supabase de até 8 jobs simultâneos, com até 10 minutos por execução | Um job ativo no catálogo. Tempo e carga do job da missão serão medidos após ativação controlada |
| Logs Supabase | Retenção de um dia no Free, 1 GB de ingestão e 100 GB de consulta | Consumo atual pendente |
| Hospedagem e builds Vercel | Hobby inclui 100 GB de Fast Data Transfer, 10 GB de Fast Origin Transfer e até 100 deployments por dia. Build de até 45 minutos | API listou zero deployments do time nas 24 horas até 13/12 às 00h36 (São Paulo), sem paginação restante. `vercel usage` retornou `Costs not found (404)`. Faltam as leituras de uso do painel, incluindo transferência e builds no período aplicável |

Fontes oficiais [Uso no Supabase](https://supabase.com/docs/guides/platform/manage-your-usage) · [Preços do Supabase](https://supabase.com/pricing) · [Egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress) · [Limites de Edge](https://supabase.com/docs/guides/functions/limits) · [Cron](https://supabase.com/docs/guides/cron) · [Changelog do Supabase](https://supabase.com/changelog) · [Vercel Hobby](https://vercel.com/docs/plans/hobby) · [Limites da Vercel](https://vercel.com/docs/limits).

**`PROJECTED_USAGE`.** O ciclo de 5 minutos prevê 288 execuções por dia e 8.928 em 31 dias. No modo SQL, essas execuções geram zero invocações de Edge. Uma invocação em cada ciclo equivaleria a 8.928 invocações, cerca de 1,79% da cota de 500.000, antes de considerar consumo existente, falhas, retries, entregas e dispositivos. A qualificação hospedada deve medir o consumo efetivo por lote com entrega elegível.

**Condição contratual da hospedagem.** A Vercel restringe o plano Hobby a uso pessoal e não comercial. A conformidade do uso do Aruka permanece sem verificação. [Política de uso da Vercel](https://vercel.com/docs/limits/fair-use-guidelines).

**Evidência pendente.** Registrar período, valores e cotas na organização Supabase (**Billing → Usage → All projects**) e no time Vercel `leandrosouzafitness` (**Usage**). No Supabase, incluir banco, Storage, egress com e sem cache, invocações Edge e logs. Na Vercel, incluir builds, transferência e avisos de limite que aparecerem. Os números históricos de G0 ficam preservados para o período em que foram coletados. [Painel Supabase](https://supabase.com/dashboard/org/ztjgxtihdeeajbpfxlra/usage) · [Painel do time Vercel](https://vercel.com/leandrosouzafitness).

## G10.5 — escopo preparado para backup e recuperação

- O lote cria oito tabelas da missão, funções e RPCs, com índices, RLS, policies, triggers e grants próprios. Os `ALTER TABLE` recaem sobre tabelas criadas pelo lote. Agenda, contratos, parcelas, acompanhamento, alunos, perfis e `auth.users` são dependências de leitura ou integridade referencial. A revisão dos comandos de nível superior encontrou zero DML sobre dados históricos, zero chamadas de agendamento e zero disparos de transporte no lote.
- Com G10.4 aprovado, conferir o ref antes de vincular a CLI no worktree da missão. Usar ferramenta oficial gratuita para guardar o schema de `public` e `private`, incluindo ACLs e dependências, e preservar o catálogo de versões de `supabase_migrations` e a referência ao deployment anterior. O escopo proporcional cobre as estruturas que o lote modifica e o histórico de migrations. As tabelas de negócio e as linhas de Auth ficam fora da exportação.
- Guardar os arquivos em pasta de acesso restrito fora do repositório. Registrar origem, horário, escopo, tamanho e SHA-256. Verificar que o arquivo abre, contém as estruturas esperadas e preserva os metadados necessários à recuperação, sem copiar conteúdo do backup para as evidências do Git.
- Em falha, conservar o deployment anterior e o scheduler inativo antes do merge. Após publicação, o procedimento prevê retorno ao deployment confirmado e desativação exclusiva do job da missão, se ele já estiver ativo. A cadeia aditiva e o histórico permanecem no banco. Uma reversão de schema exige avaliação do delta e ensaio com fixtures sintéticas em QA. Restauração de produção exige autorização específica. [Procedimento de recuperação](release-readiness.md).

`BACKUP_CREATED = NO` · `BACKUP_INTEGRITY_VERIFIED = NO` · `RESTORE_PROCEDURE_PREPARED = YES` · `RESTORE_REHEARSAL = NOT_TESTED`.
