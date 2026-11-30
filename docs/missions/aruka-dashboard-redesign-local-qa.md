# Dashboard profissional — qualificação local

Missão `ARUKA-PROFESSIONAL-DASHBOARD-REDESIGN`; baseline `ac385e8`. Implementação pronta para revisão visual do operador. Publicação pendente de autorização.

## Escopo e regras

- A receita recebida do dashboard soma pagamentos do período selecionado; KPI e gráfico foram comparados com a lista local nos cinco filtros (mês atual, anterior, 30 dias, 90 dias e personalizado).
- A receber mantém a regra anterior do dashboard, incluindo contratos atuais de acompanhamentos encerrados. O resumo do Financeiro considera somente acompanhamentos operacionais: nas fixtures, respectivamente R$ 124.956,78 e R$ 124.706,78. A diferença de R$ 250,00 corresponde ao acompanhamento encerrado. Os totais recebidos também têm períodos/escopos diferentes; não foram forçados a coincidir.
- Agenda Hoje conta compromissos que sobrepõem o dia, exceto cancelados; concluídos e faltas permanecem no total. Na fixture, o baseline contava 3, incluindo um cancelado; o novo KPI conta 2, incluindo um evento iniciado na véspera. O gráfico semanal agrupa pela data de início, como a Agenda completa.
- Avaliações representam o total histórico registrado; não há indicadores de aderência ou alertas de acesso da Área do Aluno.

## Verificações

- Lint completo e build: PASS. Testes unitários selecionados: 53/53 PASS.
- Sessão profissional autenticada exclusivamente no Supabase local: PASS. Navegação para alunos, treinos, avaliações, financeiro, agenda e gestão inteligente; perfil do aluno pelo nome e ID; novo compromisso no formulário existente; links de contratos e parcelas: PASS.
- Série recorrente, exceção cancelada, virada de semana, navegação semanal e soma diária/semanal: PASS nas fixtures locais. Filtros financeiros e independência da semana: PASS.
- Falhas controladas de alunos, pagamentos, avaliações, agenda semanal, treinos e agenda de hoje; recuperação após falha; loading e estado vazio de alunos/agenda: PASS. Falhas em alunos, pagamentos ou planos compartilham estado de indisponibilidade dos dados principais; agenda mantém estado próprio.
- Alternância e persistência da preferência de tema ao acessar outro módulo: PASS. O dashboard conserva a direção escura própria nos dois modos; demais módulos mantêm seus temas. Foco por teclado: PASS pontual; contraste medido do valor principal do KPI: 15,29:1. Não constitui auditoria WCAG completa.
- Viewports autenticadas 1920, 1536, 1440, 1366, 1024, 768, 430, 390, 360 e 320: capturadas e inspecionadas sem overflow horizontal observado. Mobile é emulação, não dispositivo físico. As oito capturas segmentadas principais e os estados vazio/erro foram inspecionados; prompt PWA dispensado pelo botão existente.
- Observação instrumentada de reload, navegação por seis módulos, filtros e semanas: nenhuma falha de rede ou erro de console na janela observada. `Failed to fetch` histórico: NOT_REPRODUCED; causa UNCONFIRMED. Uma interrupção posterior do servidor local foi identificada como conexão recusada e o servidor foi reiniciado antes de repetir o estado vazio.

## Evidências e limites

As imagens são fixtures sintéticas locais em `reports/dashboard-redesign/final/`, ignoradas pelo Git. Os arquivos `01-final-desktop-1440.png` a `08-final-mobile-students.png` mostram as seções; `qa-empty.png`, `qa-error.png` e `qa-<largura>.png` complementam os estados e tamanhos. O baseline `before-1920.png`, `before-1440.png` e `before-390.png` foi capturado com o dataset atual. Capturas são por viewport/scroll; captura longa não é requisito.

A lista de acompanhamento limita-se aos sete primeiros registros carregados; última atualização e próximo compromisso por aluno não estão disponíveis na lista. A agenda de próximos compromissos é limitada à semana selecionada. As datas das fixtures não se deslocam automaticamente em execuções futuras. Autenticação e políticas remotas não foram testadas; não houve alteração remota, infraestrutura, publicação ou custo adicional.

## Polimento incremental — 2026-11-30

O financeiro e a agenda compartilham a altura no desktop, com gráfico e escala usando a área disponível; no mobile permanecem empilhados. O acompanhamento ganhou cabeçalhos e cores para os status existentes, com indicação distinta quando o acompanhamento está encerrado e destaque para revisão vencida. A data de revisão continua visível no mobile. Fila, treinos/avaliações e check-in receberam ícones e superfícies consistentes; o botão de check-in é dourado apenas no dashboard. Textos e pluralização foram revisados.

Na fixture atual, a fila mostra **7 treinos pendentes** e o painel de sinais mostra **2 alunos sem treino ativo** por critérios diferentes. A fila usa o status contratual calculado `Ativo` e considera o ciclo de vida do treino; dentre seus sete alunos, um tem acompanhamento encerrado e um possui cobrança vencida. O painel considera apenas acompanhamentos não encerrados, sem cobrança vencida, e verifica o status cadastral da ficha. As três fichas com status cadastral `Ativo` estão em ciclo de vida de rascunho: contam como ativas no painel, mas não como ciclo ativo na fila. Não há duplicação dos alunos na fila; os textos dos componentes explicitam os escopos. Não foi alterada regra de negócio para forçar igualdade.

QA delta autenticado, com a mesma fixture: alinhamento e cabeçalhos, status e revisão mobile, perfil do aluno, abertura e fechamento do check-in e ausência de chamadas ao WhatsApp: PASS. A abertura de revisão de aluno foi verificada pelo nome e ID. Viewports 1440, 768, 390 e 320 foram inspecionadas por captura individual; mobile é emulação. Lint, build e 53 testes selecionados passaram. As sete capturas `09-polish-desktop-overview.png` a `15-polish-mobile-checkin.png` estão em `reports/dashboard-redesign/final/` e foram inspecionadas; `qa-polish-tablet.png` e `qa-polish-mobile-320.png` complementam.

As regras financeiras e de elegibilidade/envio de check-in permanecem inalteradas. As diferenças de escopo financeiro já registradas acima seguem como possível evolução futura, fora desta missão. Não houve envio de mensagem, modificação remota, infraestrutura, publicação ou custo adicional. Aprovação estética e autorização para release continuam pendentes.

Resumo para futura PR: finalizar o dashboard profissional com análise financeira, agenda semanal, acompanhamento e fila de atenção; clarificar critérios distintos dos sinais de treino e harmonizar os componentes operacionais, preservando regras existentes. Validação local autenticada, responsiva e testes descritos neste relatório.

## Release candidate — ajuste final

Gestão Inteligente e Primeiros passos receberam superfícies escuras e bordas do dashboard; o botão de Gestão é dourado e a conclusão mantém ícone e contador verdes. Os três estados de onboarding preservam progresso e ações; nenhuma regra, rota ou dado foi alterado. As oportunidades financeiras e operacionais foram registradas no backlog existente em `docs/product-audit-v2/02-priority-backlog.md`.

QA delta: lint completo e build PASS; teste isolado dos estados 0/3, 1/3 e 3/3 PASS; três testes existentes de dashboard PASS. Em sessão autenticada no Supabase local, navegação efetiva para Gestão Inteligente, cartões e progresso 3/3 PASS, sem erro de runtime observado. Viewports 1440x900 e 390x844 sem overflow; capturas `16-release-candidate-desktop-footer.png` e `17-release-candidate-mobile-footer.png` inspecionadas em `reports/dashboard-redesign/final/`. Mobile emulado; Auth/RLS remoto não validado.

Preflight local: main e origin/main conhecidos em ac385e8, branch sete commits à frente antes deste commit, sem divergência nem conflitos na comparação local. Nenhum fetch foi executado, portanto o estado remoto atual não foi confirmado. O workflow Supabase Local Quality Gates executa em PRs para main e contém lint/build e gates locais conforme os arquivos alterados; scripts modificados tornam os gates relevantes. `vercel.json` contém rewrites, mas não comprova se a integração Vercel está conectada ou se um merge publica automaticamente; verificar antes da autorização.

Título sugerido para futura PR: **feat(dashboard): concluir analytics profissional e agenda semanal**.

Descrição sugerida: reorganiza o dashboard profissional com indicadores, filtros financeiros, agenda semanal, acompanhamento de alunos e fila operacional, preservando as regras existentes. Harmoniza os cartões administrativos com o tema escuro. Validação: lint, build, testes selecionados e QA autenticado local com capturas responsivas; Auth/RLS remotos não foram validados. As diferenças de escopo financeiro e elegibilidade foram registradas para investigação futura.
