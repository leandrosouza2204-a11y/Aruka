# G10.R — adequação de escopo e requalificação

**Candidato `b6a1a51c5541e5e3dd65c1f2e8a0223260c38833`.** Base funcional anterior `2afe435`, qualificação G9 preservada em `b2cc1fe`, preflight anterior `81abe0c`.

| Escopo | Resultado |
| --- | --- |
| Agenda | Primeira confirmação, reforço, próximo atendimento e classificação pendente preservados |
| Financeiro | Contratos próximos do vencimento, vencidos e renovados, parcelas próximas do vencimento e vencidas, e encerramento automático preservados |
| Alunos | Check-in periódico às 9h, busca e seleção do aluno, início, frequência e estado ativo preservados |
| Lembretes pontuais | Revisão de treino e avaliação física desativadas no candidato. Os controles foram retirados das preferências e a seção exclusiva foi retirada dos detalhes do aluno |
| Módulos de treino e avaliações | Treinos e avaliações existentes permanecem disponíveis. O operador continua usando MFit para treinos e avaliações |
| Estratégia | Gerenciamento próprio, comercialização adiada, hospedagem Vercel Hobby mantida, risco contratual aceito pelo operador, elegibilidade sem verificação, Cloudflare arquivado |

A migration incremental usa a tabela privada de configuração do scheduler para guardar `point_reminders_enabled`, desativado por padrão. A função de elegibilidade compartilhada bloqueia a geração da Central, a criação de novas entregas e a seleção de retries pelo worker. A migration cancela apenas trabalho pendente ou em processamento dos dois tipos, inclusive leases. Datas, histórico de notificações, entregas terminais e preferências dos demais tipos ficam preservados. As políticas e os grants existentes permanecem aplicáveis. No frontend, foram removidas apenas as montagens dos controles nessas duas telas.

## Validação

| Verificação | Resultado |
| --- | --- |
| Transição SQL em QA | A CLI aplicou exclusivamente a 12ª migration ao Postgres de QA em loopback. Asserções confirmaram cancelamento de fila pendente e em processamento para os tipos pausados, histórico preservado, entrega aceita preservada e check-in pendente preservado |
| Auth e PostgREST | Dois profissionais, aluno e anônimo. Alteração de configuração privada e RPC de claim recusadas a usuários comuns. Ciclos repetidos ignoraram as duas datas, inclusive com preferências de acompanhamento e push habilitadas. O worker recusou retries sintéticos e o histórico ficou acessível apenas ao dono |
| Agenda, Financeiro e check-in | Testes integrados de geração, invalidação, deduplicação, contratos, encerramento, check-in e links passaram. 17 casos de parcelas passaram, incluindo isolamento e invalidação após pagamento e renovação |
| Build, lint e Node | Build Vite para configuração sintética, ESLint dirigido e 12 testes Node passaram. `git diff --check` passou |
| Visual e teclado | 24 novas capturas da Central, preferências, acompanhamento por aluno e detalhes do aluno. Light e Dark em 1366, 390 e 320 px, sem overflow horizontal. Foco por teclado no início do check-in e área de toque do botão de salvar verificados. Frequência de 14 dias e estado ativo persistidos via UI |
| PWA e Web Push externo | Mantidos os resultados de G9. Upgrade automático local falhou em uma aba e foi intermitente em duas. Recuperação assistida passou localmente. Validação física, Edge hospedado e entrega em dispositivos seguem pendentes |

[Capturas e hashes](screenshots/g10r/inventory.json) · [Qualificação G9](g9-evidence.md).

## Inventário e publicação

As 11 migrations originais correspondem byte a byte aos blobs do RC anterior. O [inventário G10.R](migrations.g10r.git.sha256) acrescenta a versão `20261213151914`, SHA-256 `8CDDC1C843163D1992BE674E01DF5092FB3028FD2A5DDD77875774B60008E569`. O catálogo de QA tem 59 versões, incluindo sua baseline exclusiva. Produção tem 46. A aplicação integral levará a 58.

Às 12h28 de 13/12/2026 em São Paulo, a CLI Supabase 2.120.0 executou `db push --linked --dry-run --skip-vault` no destino `vrizeuhuhvtvbrmtvdik`. O resultado listou exatamente os 12 arquivos, na ordem confirmada. O operador autorizou a 12ª migration após a simulação e confirmou disponibilidade após o CI. O manifesto protegido `dry-run-g10r.verified.json` tem SHA-256 `3D6AC03435BE1FCC80A3509DB57EDAB67890A0DBA289ABBACF5806CBF7ACDF59`. Os hashes do backup protegido existente voltaram a conferir. A restauração permanece sem ensaio.

**Preview.** A Vercel aplica as mesmas entradas de URL e chave pública do Supabase aos alvos Production e Preview. O `vercel.json` desativa o deployment automático somente para `feat/aruka-smart-notifications`, recurso gratuito documentado pela Vercel. A `main` segue elegível para deploy automático, e o check obrigatório `validation` permanece no GitHub Actions com Supabase local isolado. [Configuração Git da Vercel](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled).

O [PR #190](https://github.com/leandrosouza2204-a11y/Aruka/pull/190) foi aberto em rascunho. O GitHub registrou zero deployments do SHA inicial. O [primeiro CI](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49128475257) passou lint e build e parou na expectativa histórica de 46 migrations. O contrato de validação passou a enumerar o lote autorizado e a exigir as contagens resultantes do schema, preservando a verificação exata da cadeia, a baseline exclusiva de QA e todos os checks obrigatórios. Nenhum SQL ou arquivo funcional foi alterado nessa correção.

O [segundo CI](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49129017085) aprovou os gates estáticos e detectou outra lista histórica no preflight do bootstrap. O preflight, a validação de reprodutibilidade e o teste de worktree limpo agora consomem a lista canônica já existente. A ordem e a correspondência exata continuam obrigatórias.

O [terceiro CI](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49129626696) aplicou a cadeia sintética até o primeiro marcador UTF-8 BOM. A CLI 2.109.1 interpretou o marcador como parte de `begin`. O bootstrap tira somente os três bytes do marcador das cópias efêmeras, preservando os SQL versionados. A CLI oficial 2.120.0, usada na preparação da publicação, registrou uma migration sintética com BOM via `db push` no QA temporário em loopback, com exit code zero.
