# Inventário de evidências do G9

## Identificação do candidato

- Branch `feat/aruka-smart-notifications`. Checkpoint do código de produto `2afe435d1bae26fd4a3af391f21a0bc5a9814727`. Baseline `35cfe790d6015c6bffb693a2a37edb37f0e3d032`.
- Build Vite de QA com Auth/PostgREST de loopback e perfil sintético. A entrada carregada é `/assets/index-DJTdPloB.js`. Os SHA-256 abaixo identificam o build local ensaiado.
- `index.html` · `3338a5c4b5418a01eaf10242e28c7075ccb6d6ec2168a111e83bd1cdfef26b79`.
- Bundle de entrada · `9365f1e77235151bc09259caf590704a2a38f45f28cfeeb743ba8aebcd2b30a9`.
- `sw.js` · `3bea13630b669d14e3ea3e4e9525e29a33d46fc43a88b0b9a422435c9eb43739`.

## Evidências desta etapa

| Artefato | Cobertura |
| --- | --- |
| [Capturas e inventário visual](qualification-visual.md#g9--acabamento-e-verificação-do-candidato) | Dezoito capturas após carregamento, em 320, 390 e 1366 px, com hashes por cenário em [inventory.json](screenshots/g9-final/inventory.json). |
| [QA G9](qa-vertical.md) | Renderização, nomes acessíveis, toque, teclado, confirmação, salvamento, remoção, sincronização e link contextual. |
| [Qualificação do PWA](pwa-upgrade.md) | Aceitação condicionada e recuperação no mesmo build em [A](pwa-upgrade-g9-baseline-recovery.json) e [B](pwa-upgrade-g9-assisted-recovery.json). Os resultados automáticos anteriores continuam preservados. |
| [Migrations canônicas](migrations.git.sha256) | SHA-256 dos blobs Git das 11 migrations adicionadas desde o baseline local. As 58 versões do QA foram conferidas pelo catálogo existente. |
| [Plano de publicação](release-readiness.md) | Banco e segurança verificados antes do merge, ativação por etapas e retorno ao scheduler somente SQL. |

## Evidências reaproveitadas

- As imagens em `screenshots/` e `screenshots/refinement/` documentam, respectivamente, as versões anterior e refinada da Central. A [qualificação visual anterior](qualification-visual.md) contém as antecedências da Agenda e o primeiro ensaio da orientação do PWA.
- O [QA anterior](qa-vertical.md) preserva a cadeia de 58 migrations, Auth/PostgREST, ciclo SQL, 17 casos financeiros, 31 testes Node e três testes Deno. Estes resultados pertencem ao checkpoint anterior.
- O [inventário histórico de migrations](migrations.sha256) preserva os hashes registrados no checkout da época. Quatro entradas diferem dos blobs Git por terminação de linha. Cada hash histórico foi conferido contra o blob ou o arquivo local correspondente. Usar o inventário canônico para comparar commits.
- A [qualificação de Web Push](web-push-qualification.md) preserva a inscrição e a revogação no Chrome gráfico. Entrega, Edge hospedado e validação física permanecem pendentes.

O commit documental que contém este inventário encerra a qualificação local. Para conferência, usar `git rev-parse HEAD`, `git status --short --branch` e `git diff --check`. O encerramento local pressupõe worktree limpo e mantém a publicação separada como ação dependente de autorização.
