# Interfaces alteradas na qualificação local

O conceito da Central de `42ad0b6` foi aprovado pelo operador. A Central mantém as [capturas aprovadas](visual-refinement.md). As imagens a seguir usam somente dados sintéticos e registram as interfaces alteradas nesta continuação.

| Interface | Mobile 320 | Mobile 390 | Desktop 1366 |
| --- | --- | --- | --- |
| Antecedências da Agenda | [Light](screenshots/qualification/agenda-leads-light-320.png) · [Dark](screenshots/qualification/agenda-leads-dark-320.png) | [Light](screenshots/qualification/agenda-leads-light-390.png) · [Dark](screenshots/qualification/agenda-leads-dark-390.png) | [Light](screenshots/qualification/agenda-leads-light-1366.png) · [Dark](screenshots/qualification/agenda-leads-dark-1366.png) |
| Acompanhamento nas preferências | [Light](screenshots/qualification/monitoring-preferences-light-320.png) · [Dark](screenshots/qualification/monitoring-preferences-dark-320.png) | [Light](screenshots/qualification/monitoring-preferences-light-390.png) · [Dark](screenshots/qualification/monitoring-preferences-dark-390.png) | [Light](screenshots/qualification/monitoring-preferences-light-1366.png) · [Dark](screenshots/qualification/monitoring-preferences-dark-1366.png) |
| Acompanhamento no aluno | [Light](screenshots/qualification/monitoring-student-light-320.png) · [Dark](screenshots/qualification/monitoring-student-dark-320.png) | [Light](screenshots/qualification/monitoring-student-light-390.png) · [Dark](screenshots/qualification/monitoring-student-dark-390.png) | [Light](screenshots/qualification/monitoring-student-light-1366.png) · [Dark](screenshots/qualification/monitoring-student-dark-1366.png) |
| Recuperação assistida do PWA | | [Dark](screenshots/qualification/pwa-recovery-dark-390.png) | |

O ensaio confirmou os valores iniciais de 48, 24 e 2 horas, persistiu 1,55 hora como 93 minutos e abriu, pelo deep link do aluno, a data registrada nas preferências. A remoção nos detalhes do aluno foi confirmada. As seções medidas couberam nas três larguras. A validação em PWA instalado fica para a etapa física.

## G9 — acabamento e verificação do candidato

Os quatro arquivos `light-1366`, `dark-1366`, `light-390` e `dark-390` diretamente em `screenshots/` vieram de `582d359` e mostram a versão anterior ao refinamento. O conceito aprovado em `42ad0b6` está em `screenshots/refinement/`, a partir de `7ef1446`. O código da Central permanece com contador, filtros compactos, cores semânticas, ações por ícones, cabeçalho acessível e rolagem contida. A Central e as antecedências aprovadas da Agenda foram preservadas nesta etapa.

No checkpoint de código `2afe435`, o acompanhamento mantém cada data junto de ações nomeadas de 44 × 44 px e do estado do agendamento. A linha pode quebrar quando o espaço disponível exigir. O diálogo compartilhado confirma a retirada, e os detalhes do aluno usam os tokens Global Premium no botão Editar aluno e nas observações Dark.

| Cenário carregado com dados sintéticos | Mobile 320 | Mobile 390 | Desktop 1366 |
| --- | --- | --- | --- |
| Central aprovada | [Light](screenshots/g9-final/central-light-320.png) · [Dark](screenshots/g9-final/central-dark-320.png) | [Light](screenshots/g9-final/central-light-390.png) · [Dark](screenshots/g9-final/central-dark-390.png) | [Light](screenshots/g9-final/central-light-1366.png) · [Dark](screenshots/g9-final/central-dark-1366.png) |
| Acompanhamento nas preferências | [Light](screenshots/g9-final/monitoring-preferences-light-320.png) · [Dark](screenshots/g9-final/monitoring-preferences-dark-320.png) | [Light](screenshots/g9-final/monitoring-preferences-light-390.png) · [Dark](screenshots/g9-final/monitoring-preferences-dark-390.png) | [Light](screenshots/g9-final/monitoring-preferences-light-1366.png) · [Dark](screenshots/g9-final/monitoring-preferences-dark-1366.png) |
| Acompanhamento nos detalhes do aluno | [Light](screenshots/g9-final/monitoring-student-light-320.png) · [Dark](screenshots/g9-final/monitoring-student-dark-320.png) | [Light](screenshots/g9-final/monitoring-student-light-390.png) · [Dark](screenshots/g9-final/monitoring-student-dark-390.png) | [Light](screenshots/g9-final/monitoring-student-light-1366.png) · [Dark](screenshots/g9-final/monitoring-student-dark-1366.png) |

As 18 capturas foram feitas após carregar dados e estabilizar o tema. A Central manteve o contador de 23 itens no cenário de QA e apresentou filtros, ações e rolagem esperados. O acompanhamento coube nas três larguras sem excesso horizontal e com as ações na linha do campo. O estado mudou de “Data programada” para “Data removida” após confirmação. O cancelamento preservou a data e devolveu o foco ao controle. [Medições e hashes das capturas](screenshots/g9-final/inventory.json) · [Identificação do build](g9-evidence.md)
