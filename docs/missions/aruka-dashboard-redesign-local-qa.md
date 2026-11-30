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
