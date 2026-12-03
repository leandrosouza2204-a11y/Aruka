# Experiência profissional Dark Premium

O Hotfix 02 foi publicado pelo PR #178 após autorização do operador e aprovação do CI obrigatório. O merge `aebed274b0a25ff53e52781e64893bd3b2566b1f` foi publicado em produção e o smoke técnico passou. Em 2 de dezembro de 2026, o operador aprovou os 12 itens da homologação no PWA Android instalado, sem regressões funcionais reportadas. A missão Global Dark Premium está concluída. [Estado e evidências](../../ARUKA-GLOBAL-DARK-PREMIUM-EXECUTION-STATE.md#encerramento-e-homologação-física) · [PR #178](https://github.com/leandrosouza2204-a11y/Aruka/pull/178)

## Missão futura — Global Light Premium Professional Experience Unification

Após o encerramento da missão Dark Premium, planeja-se uma identidade clara que compartilhe estrutura, hierarquia, tipografia, espaçamento, componentes, cards, formulários, tabelas, indicadores, modais, navegação, responsividade e acessibilidade com o tema escuro. A diferenciação usará principalmente tokens semânticos de cores, superfícies, contraste e sombras. A paleta final depende da aprovação visual do operador. O Dark Premium permanece como padrão profissional.

A futura missão prevê substituir a identidade azul legada por uma identidade clara institucional, com dourado adequado ao contraste das superfícies claras. Ela preservará o design system, os layouts, as regras de negócio, a alternância manual e o Dark Premium, com custo recorrente adicional de R$ 0,00.

O Dashboard publicado é a referência visual. A missão mantém os fluxos, permissões e dados existentes e organiza a navegação profissional em Principal, Acompanhamento de alunos, Gestão do negócio e Conta e segurança.

## Estratégia por ciclos

A fundação da implementação e sua qualificação estão concluídas. D0 e D1 estão concluídos. Cada ciclo requalificou a interface e os fluxos que afetou. Os checkpoints de D2 a D7 registram as verificações de cada etapa.

| Ciclo | Escopo |
| --- | --- |
| 01 | Agenda, Alunos e Financeiro |
| 02 | Treinos e Exercícios |
| 03 | Avaliações e Contato com alunos |
| 04 | Gestão Inteligente e Planos |
| 05 | Administração, Logs, Alterar senha e revisão complementar de Login e Recuperação |
| D6–D7 | Validação integrada e qualificação global do RC |

O Ciclo 01 concluiu a implementação, o QA técnico e os refinamentos da revisão visual. A revisão considerou a direção satisfatória, com ajustes de calendário, ficha mobile de alunos, tabela financeira e texto de cobrança. O operador autorizou a continuidade para Treinos e Exercícios após as correções, a validação dirigida e o checkpoint do Ciclo 01.

O Ciclo 02 concluiu a implementação e o QA técnico de Treinos e Exercícios. A entrega reúne cabeçalhos, filtros e cartões compactos, superfícies dos formulários e modais integradas ao tema e foco inicial nos modais. Lint, build, 148 testes direcionados e o walkthrough autenticado passaram. O walkthrough confirmou a edição e a persistência de um treino ativo com o aluno preservado, além das ações permitidas nos quatro estados. A expectativa histórica incorreta do teste de Treinos foi atualizada conforme a regra documentada.

A [revisão visual local do Ciclo 02](../../reports/post-release-hotfix/screenshots/global-dark-premium-cycle-02/index.html) reúne as capturas com dados sintéticos. O operador aprovou a direção visual com refinamentos e autorizou o avanço para Avaliações e Contato com alunos após a validação dirigida dos ajustes do Ciclo 02.

O Ciclo 02 está concluído no checkpoint `5c2e0db`. O QA dos refinamentos verificou o editor em quatro larguras mobile, as seis etapas do assistente, o seletor de exercícios, os três modos exclusivos de mídia e as ações e notificações de treino ativo e arquivado. Lint, build e 85 testes pertinentes passaram. [Índice dos refinamentos](../../reports/post-release-hotfix/screenshots/global-dark-premium-cycle-02-refinements/index.html)

O Ciclo 03 concluiu a implementação e o QA técnico de Avaliações, Anamnese e Contato com alunos. Lint, build e 27 testes direcionados passaram. No ambiente autenticado local, a avaliação e a anamnese sintéticas foram salvas e permaneceram após recarregar. A validação também cobriu contexto do aluno, PDF, foco, recuperação de falha de carregamento e persistência de Contato com restauração das configurações iniciais. [Índice visual do Ciclo 03](../../reports/post-release-hotfix/screenshots/global-dark-premium-cycle-03/index.html)

A revisão externa recomendou aprovação dos Ciclos 02 e 03 com ressalvas. O início do Ciclo 04 validou a superfície do treino selecionado, a borda e as ações destrutivas de Avaliações, além do fundo e da navegação no estado de erro de Contato. O escopo principal do Ciclo 04 permanece Gestão Inteligente e Planos, seguido de Administração, Logs e Alterar senha no Ciclo 05.

O Ciclo 04 concluiu a implementação e o QA técnico de Gestão Inteligente e Planos. Lint, build e 86 testes direcionados passaram. A revisão externa considerou a direção satisfatória e o operador autorizou o Ciclo 05. Os ajustes residuais de detalhamento, status, rolagem nativa e cartões mobile passaram no Chrome local. [Índice visual do Ciclo 04](../../reports/post-release-hotfix/screenshots/global-dark-premium-cycle-04/index.html)

O Ciclo 05 concluiu a implementação e o QA de Administração, Logs e Alterar senha. O administrador sintético autorizado abriu as rotas e o profissional foi redirecionado. A troca de senha e a restauração da credencial da fixture foram verificadas no Supabase local. As capturas cobrem os estados principais dos módulos, a navegação dos dois perfis e os residuais do Ciclo 04. [Índice visual do Ciclo 05](../../reports/post-release-hotfix/screenshots/global-dark-premium-cycle-05/index.html)

Na revisão final, o operador aprovou o Ciclo 04 e as áreas concluídas do Ciclo 05. A conferência confirmou que os botões secundários de Administração e Logs e a confirmação tonal já estavam corretos no checkpoint anterior. O candidato atual alinhou os filtros administrativos no desktop, ajustou os ícones auxiliares do Mais e integrou o aviso profissional de instalação aos tokens do Dashboard. [Índice dos refinamentos finais](../../reports/post-release-hotfix/screenshots/global-dark-premium-cycle-05-final/index.html)

O validador do pacote histórico consulta a baseline não executável com checksum e confere as sete entradas da janela original. O candidato `f0ddfd4` passou em 1.314 testes, lint, build e no smoke de 16 pontos com as duas identidades locais. A qualificação técnica está concluída. [Evidências do candidato](../../reports/post-release-hotfix/screenshots/global-dark-premium-rc/index.html)

Em 2 de dezembro de 2026, o operador aprovou a revisão visual original com observações, aceitou o risco residual do teste físico do PWA e autorizou a publicação. O preflight qualificou o RC como `READY_FOR_RELEASE`. Naquele momento a homologação física estava prevista para o PWA instalado após a publicação. [Decisão, recuperação e checklist pós-publicação](../../ARUKA-GLOBAL-DARK-PREMIUM-EXECUTION-STATE.md)

No release original, o PR #176 foi integrado e o deployment automático do commit `1e3326bfdec4116651595a8aca9575eb46714526` chegou a `READY` em produção. Os checks obrigatórios do PR e da `main` passaram. O smoke técnico confirmou as rotas públicas, a proteção das rotas privadas e os assets do PWA. A `main` local foi sincronizada e o preview descartável foi encerrado. [PR integrado](https://github.com/leandrosouza2204-a11y/Aruka/pull/176) · [CI da main](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/46903748331)

A homologação Android do release original aprovou a nova navegação e o carregamento, com inconsistência de tema no Mais e nos módulos observados. A reprodução do Hotfix 01 confirmou a gravação automática do tema claro e a aplicação incondicional de tokens escuros aos grupos do Mais. O ajuste preservou preferências existentes, definiu o padrão profissional para quem não tinha escolha e manteve o seletor acessível pelo Mais. O candidato `b3f5966` passou pela qualificação local nos dois temas, incluindo a atualização do PWA entre builds com sessão preservada. Em 2 de dezembro de 2026, após autorização do operador, o check obrigatório passou e o PR #177 foi integrado como `0edc2871cb102bdf9fdb6fdac26afbfab8d98e5e`. O Preview e o smoke de produção passaram. Naquele momento a missão aguardava confirmação no PWA instalado. [Estado do Hotfix 01](../../ARUKA-GLOBAL-DARK-PREMIUM-EXECUTION-STATE.md#hotfix-01--consistência-do-tema) · [PR #177](https://github.com/leandrosouza2204-a11y/Aruka/pull/177)
