# G9.R.1 — Polimento final da Agenda

Comparação com o checkpoint local `a77b0d197a300fa2a15cdbd1e7758ba1f647726c` na branch `fix/agenda-premium-refinement`. O build de referência foi extraído desse commit para um diretório descartável. Os dois builds usam a mesma composição de fixtures sintéticas no QA isolado.

## Capturas comparativas

| Cenário | G9.R | G9.R.1 |
| --- | --- | --- |
| Histórico desktop Light | [Antes](before/history-light-1440.png) | [Depois](after/history-light-1440.png) |
| Histórico desktop Dark | [Antes](before/history-dark-1440.png) | [Depois](after/history-dark-1440.png) |
| Resumo mobile Light | [Antes](before/summary-light-390.png) | [Depois](after/summary-light-390.png) |
| Resumo mobile Dark | [Antes](before/summary-dark-390.png) | [Depois](after/summary-dark-390.png) |
| Atendimentos mobile | [Antes](before/attendances-light-390.png) | [Depois](after/attendances-light-390.png) |
| Alterações mobile | [Antes](before/changes-light-390.png) | [Depois](after/changes-light-390.png) |
| Calendário com títulos longos | [Antes](before/calendar-dark-1440.png) | [Depois](after/calendar-dark-1440.png) |
| Atendimento pendente | [Antes](before/pending-light-390.png) | [Depois](after/pending-light-390.png) |
| Detalhes mobile | [Antes](before/details-light-390.png) | [Depois](after/details-light-390.png) |
| Detalhes desktop | [Antes](before/details-light-1440.png) | [Depois](after/details-light-1440.png) |

## Escopo

- Os dois cards usam os tokens semânticos para distinguir os valores de atendimento, com percentuais neutros e barras mais visíveis. Os valores e horas futuras continuam vindo do mesmo cálculo.
- O histórico mantém mês, filtro e paginação em uma única instância. A navegação por Resumo, Atendimentos e Alterações aparece no mobile.
- Tabela, calendário e detalhes compartilham a regra de exibição da pendência e preservam o status de origem. Títulos têm até duas linhas e o botão conserva o nome completo.
- As ações de detalhes mantêm os mesmos controles. No mobile, os botões têm largura uniforme, os históricos têm uma linha por aluno e o modal se ajusta ao conteúdo dentro da área segura.

## QA dirigido

- Chrome no QA isolado `aruka-agenda-qa-final`, com 84 medições em Light e Dark nas larguras de 1440, 1366, 1280, 768, 390, 360 e 320 px. O excesso horizontal medido na página e dentro dos modais foi de 0 px. A simulação a 320 × 490 px confirmou a rolagem interna até o cancelamento e os limites da área segura. [Matriz do candidato](after/matrix.json).
- Os 13 valores exibidos no histórico coincidiram com os do checkpoint anterior, incluindo horas futuras e ocupação indisponível. [Valores de referência](before/metrics.json) · [Valores do candidato](after/metrics.json).
- As três seções trocaram de mês, mantiveram a seção ativa e reutilizaram a leitura mensal durante a navegação. As trocas de seção preservaram o filtro e a paginação. Tab, Espaço e Escape confirmaram navegação, ativação, foco e fechamento.
- O navegador verificou títulos curtos e longos em Dia, Semana e Mês, pendência com status de origem preservado, deep links para compromisso e histórico de dois participantes e abertura das ações de confirmação, edição, preparação de mensagem e cancelamento.
- Passaram 47 testes dirigidos de Agenda e dashboard, lint, build e `git diff --check`.

## Arquivos alterados

- `src/features/agenda/components/` — `AgendaStudentHistoryModal.jsx`, `AgendaStatusBadge.jsx`, `AgendaEventCard.jsx`, `AgendaCalendar.jsx` e `AgendaDetailsModal.jsx`.
- `src/features/agenda/` — `agendaPresentation.js` e `agenda-premium.css`.
- `tests/agenda-professional-evolution/` — `auth-postgrest.mjs`, `browser-smoke.mjs` e `polish-evidence.mjs` executam a comparação. O runner `premium-evidence.mjs` também reconhece a navegação mobile.
- Evidências em `reports/agenda-professional-evolution/g9r1/` e checkpoint no estado de execução.

## Limitações

O RPC do histórico não fornece o motivo da alteração no payload atual. A timeline conserva a hora do registro, os valores anterior e posterior disponíveis, e o aviso de cobertura. As dimensões e áreas seguras da captura são emuladas no Chrome. A validação física de desktop e a atualização do PWA instalado ficam para depois da aprovação visual e da publicação.
