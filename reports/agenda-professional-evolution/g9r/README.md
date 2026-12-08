# G9.R — Refinamento visual da Agenda

Base publicada em `35a046a3c80fb1b04b38607acc3b73739341e9d5`. Candidato na branch local `fix/agenda-premium-refinement`.

## Auditoria

O histórico usava o layout do compartilhamento semanal para a navegação e os controles. As duas listas de dados eram renderizadas com `ul`, `li` e links sem um estilo específico. No mobile, as regras do compartilhamento empilhavam a navegação por mês. No calendário, regras separadas de temas faziam as categorias e os estados competirem pela cor de borda. O modal de detalhes concentrava todas as ações na mesma grade, com cancelamento em destaque.

No primeiro ensaio da tabela nova, o overflow a 768 px veio de uma regra global que fixava a largura mínima das tabelas em 760 px. A tabela do histórico agora define sua própria largura mínima e permite a quebra de texto.

`AgendaPage.jsx` renderiza o calendário e os modais. `AgendaCalendar.jsx` delega os compromissos de Dia, Semana e Mês a `AgendaEventCard.jsx`. O modal de mensagens contextuais foi inspecionado e sua preparação continuou com o componente e os controles compartilhados existentes.

## Comparação visual

As capturas usam a stack local isolada, dois profissionais de teste e atendimentos sintéticos. O Chrome emula as dimensões e as áreas seguras. O calendário da semana contém os cinco status da ocorrência.

| Cenário | Publicado | Refinado |
| --- | --- | --- |
| Histórico desktop Light, 1440 px | [Antes](before/history-light-1440.png) | [Depois](after/history-light-1440.png) |
| Histórico desktop Dark, 1440 px | [Antes](before/history-dark-1440.png) | [Depois](after/history-dark-1440.png) |
| Histórico mobile Light, 390 px | [Antes](before/history-light-390.png) | [Depois](after/history-light-390.png) |
| Histórico mobile Dark, 390 px | [Antes](before/history-dark-390.png) | [Depois](after/history-dark-390.png) |
| Calendário semanal Dark, 1440 px | [Antes](before/calendar-dark-1440.png) | [Depois](after/calendar-dark-1440.png) |
| Detalhes desktop Light, 1440 px | [Antes](before/details-light-1440.png) | [Depois](after/details-light-1440.png) |
| Detalhes mobile Light, 390 px | [Antes](before/details-light-390.png) | [Depois](after/details-light-390.png) |
| Alterações registradas Dark, 1440 px | [Antes](before/timeline-dark-1440.png) | [Depois](after/timeline-dark-1440.png) |

Para conferir a tabela de três colunas no celular, veja o trecho rolado em [Light](after/table-light-390.png) e [Dark](after/table-dark-390.png).

## QA direcionado

- As 90 medições do candidato cobriram histórico, detalhes, Dia, Semana e Mês nas nove larguras pedidas, de 1920 a 320 px, em Light e Dark. O navegador verificou a largura do documento e do conteúdo dos modais, além dos limites verticais dos diálogos. [Matriz do candidato](after/matrix.json) · [Medições da versão publicada](before/matrix.json)
- O teste do histórico verificou a paginação em blocos de 20, o filtro Confirmado com totais preservados, o mês vazio, a carga, a falha controlada do RPC e a recuperação, o deep link da tabela, a rolagem interna, a área segura e o fechamento com Escape. O calendário semanal incluiu os cinco status.
- As suítes dirigidas passaram 47 testes de Agenda, dashboard, indicadores, mensagens, compartilhamento semanal e ICS.
- O smoke completo da Agenda no Chrome validou novamente os fluxos protegidos de confirmação, reagendamento e cancelamento, os rascunhos por destinatário, isolamento dos deep links e recuperação após erro. Lint, build e `git diff --check` passaram.

## Escopo e limitações

- Dois cartões preservam os indicadores do conjunto completo. A ocupação continua indisponível quando faltam dados de capacidade. A duração exibida continua sendo a prevista. A tabela preserva os links de atendimento e o filtro de pendências.
- A linha do tempo apresenta o instante do registro e valores anteriores e posteriores disponíveis. O RPC ativo entrega os instantes iniciais dos reagendamentos e os estados. O modo de apresentação aceita o motivo quando oferecido no payload. O RPC atual omite esse campo.
- O operador relatou aprovação em Android 16 e no PWA já instalado para a versão publicada. A atualização inicial do PWA apresentou falha, seguida de nova tentativa e navegação. A causa permanece indeterminada. O checklist físico de desktop segue pendente.

## Arquivos alterados

- Apresentação da Agenda em `src/features/agenda/`. `AgendaStudentHistoryModal.jsx`, `AgendaEventCard.jsx`, `AgendaDetailsModal.jsx` e `AgendaPage.jsx` usam `AgendaStatusBadge.jsx`, `agendaPresentation.js` e `agenda-premium.css`.
- Regras antigas específicas da Agenda foram substituídas em `src/index.css`, `src/professional-premium.css` e `src/theme/scheduleLightPremium.css`.
- O QA está em `tests/agenda-professional-evolution/`. `auth-postgrest.mjs` prepara as fixtures, `browser-smoke.mjs` executa a aplicação e `premium-evidence.mjs` registra as medições e capturas.
- Evidências em `reports/agenda-professional-evolution/g9r/`, com referência na auditoria e registro no estado de execução da missão.
