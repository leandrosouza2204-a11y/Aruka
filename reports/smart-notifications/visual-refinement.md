# Revisão visual da Central de Notificações

`G6.R_VISUAL_APPROVAL = APPROVED` para o conceito visual apresentado no checkpoint `42ad0b6`, conforme decisão do operador nesta retomada. Validação física pendente. As capturas do candidato usam 25 registros sintéticos de Agenda, Financeiro e Acompanhamento, com itens lidos e não lidos. As capturas anteriores mostram mensagens de teste de Agenda com descrições mais longas. A contagem compara os cards integralmente visíveis nas imagens a 820 px de altura, com a lista na posição inicial.

| Tela | Anterior | Candidato | Cards completos |
| --- | --- | --- | --- |
| Mobile Light 390 | [Captura](screenshots/light-390.png) | [Captura](screenshots/refinement/light-390.png) | 2 → 4 |
| Mobile Dark 390 | [Captura](screenshots/dark-390.png) | [Captura](screenshots/refinement/dark-390.png) | 2 → 4 |
| Mobile 320 | | [Light](screenshots/refinement/light-320.png) · [Dark](screenshots/refinement/dark-320.png) | 3 em cada tema |
| Desktop Light 1366 | [Captura](screenshots/light-1366.png) | [Captura](screenshots/refinement/light-1366.png) | |
| Desktop Dark 1366 | [Captura](screenshots/dark-1366.png) | [Captura](screenshots/refinement/dark-1366.png) | |

A [matriz de responsividade](screenshots/refinement/matrix.json) registra zero excesso horizontal e bloqueio de rolagem da página nas nove larguras de 320 a 1920 px em Light e Dark. O ensaio do Chrome confirmou contenção de foco com Tab e Shift+Tab, Escape, retorno de foco, leitura, adiamento, dispensa, categorias e navegação por ação contextual.

- [Preferências Light](screenshots/refinement/preferences-light.png) · [Preferências Dark](screenshots/refinement/preferences-dark.png) · [Canais, silêncio e dispositivos](screenshots/refinement/preferences-channels-dark.png)
- [Descrição longa em 320 px](screenshots/refinement/long-description.png) · [Estado vazio](screenshots/refinement/empty-unread.png) · [Erro com nova tentativa](screenshots/refinement/error.png)
