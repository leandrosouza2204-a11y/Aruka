# Aruka Global Dark Premium — estado da execução

- MISSION_STATUS: IN_PROGRESS. CURRENT_GATE: D2. BASELINE_COMMIT: 8f2fe105ef2d1d21385c28d45c71f8dccf7460e2. Branch: feat/global-dark-premium.
- D0: operador confirmou 28/28 validações em produção e reconciliação histórica. Hotfix anterior concluído, auditoria encerrada com cobertura parcial e impacto adicional desconhecido. A causa do login duplicado permanece desconhecida.
- D1: rotas profissionais identificadas em App.jsx — Dashboard, Agenda, Alunos, Financeiro, Planos, Gestão Inteligente, Avaliações, Treinos, Exercícios, Contato, Administração, Logs e Alterar senha. Login e recuperação são rotas de acesso. Área do aluno e documentos legais permanecem no escopo existente.
- D2: implementação inicial de configuração compartilhada da navegação e agrupamento desktop/mobile. A qualificação visual e as demais telas permanecem pendentes. Dashboard usa superfícies #0b1019, #151e2c, borda #283344, texto #f1f5f9 e texto secundário #a6b5c8.
- Validação incremental: dois testes da configuração de navegação e lint dos arquivos alterados passaram. Build de produção passou. Ainda faltam QA autenticado, evidências visuais, responsividade e validação das rotas. A sidebar recolhida precisa ser investigada, pois o controle atual abre o menu da conta.
- PUBLICATION_AUTHORIZATION: PENDING_AUTHORIZATION. DATABASE_CHANGE_STATUS: NONE. INFRASTRUCTURE_CHANGE_STATUS: NONE. ADDITIONAL_RECURRING_COST: R$ 0,00.
- Retomada D2/D3: o botão existente abre o menu da conta e não havia controle de recolhimento. Foi adicionado controle separado com persistência local, títulos acessíveis, grupos e ajuste da área principal em desktop. O QA autenticado local passou em Contato nas larguras 1920, 1440, 1366, 1024, 768, 390 e 320, com recolhimento e expansão, navegação até Financeiro, menu de conta, rolagem e validação do formulário. Em uma das execuções o carregamento não estabilizou nas primeiras larguras, então a evidência visual deve ser complementada. Uma captura real da sidebar recolhida foi inspecionada. Não há evidência suficiente para declarar toda a navegação ou o design system PASS.
- Contato recebeu duas colunas no desktop e cores do Dashboard no tema escuro. Os seis testes de navegação e regras de contato e o lint do componente Sidebar passaram. O tema escuro de Contato e as demais rotas ainda precisam de QA visual. A captura local está em reports/post-release-hotfix/screenshots/contact-sidebar-collapsed.png e não foi versionada.
- NEXT_ACTION: validar navegação e tema escuro autenticados, incluindo perfil admin e PWA. Continuar D3 em Alunos, Treinos, Exercícios e Avaliações, seguido por D4, D5, D6 e D7. O candidato segue IN_PROGRESS.

## Implementação incremental — retomada implementation first

As superfícies compartilhadas do tema escuro usam os tokens do Dashboard em listas, formulários, tabelas e ações identificadas nas rotas profissionais. Exercícios recebeu grid responsivo. Login e Alterar senha receberam classes de escopo visual sem mudanças no fluxo de autenticação. As regras preservam a seleção existente de tema e incluem tratamento de impressão. A implementação ainda precisa de revisão dos componentes específicos, modais e estados em cada rota.

| Rota | Implementação | Desktop, mobile, tema escuro, funcionalidade e evidência visual |
| --- | --- | --- |
| Dashboard | Referência existente | QA integrado pendente |
| Alunos, Treinos, Exercícios, Avaliações | Superfícies compartilhadas iniciadas | Pendente |
| Contato | Layout e tema escuro iniciados | Layout claro parcial, tema escuro pendente |
| Agenda, Financeiro, Gestão Inteligente, Planos, Administração, Logs | Superfícies compartilhadas iniciadas | Pendente |
| Alterar senha, Login, Recuperação | Escopo visual iniciado | Pendente |

VALIDATION_PENDING: modais, detalhes, estados vazios, contrastes, impressão, navegação autenticada, perfil administrativo e todas as resoluções representativas. D2_IMPLEMENTATION, D3_IMPLEMENTATION, D4_IMPLEMENTATION e D5_IMPLEMENTATION permanecem IN_PROGRESS. QA_VISUAL_STABILIZATION: PENDING_COMPLEMENTARY_EVIDENCE. PUBLICATION_AUTHORIZATION: PENDING_AUTHORIZATION. NEXT_ACTION: concluir tratamentos específicos de componentes e estados, depois executar D6 e D7.

Retomada posterior: Exercícios recebeu estrutura visual específica para mídia, metadados e ações. Agenda recebeu tratamento do calendário e estados de eventos no tema escuro. Modais de Alunos, Exercícios, Financeiro e Agenda receberam superfícies e controles escopados, inclusive portais. Login e Alterar senha receberam estados visuais acessíveis. Em Contato, o feedback de validação passou a usar o estado e o ícone de erro. A apresentação escura de Contato foi inspecionada em navegador local, inclusive sidebar recolhida, e o QA autenticado verificou sete larguras com carregamento estável, rolagem, validação, menus e navegação. Os demais módulos e modais ainda exigem inspeção visual e funcional.

Regressão incremental: 12 testes de login, navegação e contato; oito testes de associação contratual e parcelamento; lint dos componentes alterados; build; e cenário financeiro autenticado com contratação, renovação, cancelamento, retry e consumidores passaram. QA_VISUAL_STABILIZATION: CONTACT_COMPLEMENTED; as demais rotas estão pendentes. D2–D5 continuam IN_PROGRESS. GLOBAL_DARK_PREMIUM_RC_STATUS: NOT_READY. Próximo passo: tratamentos específicos restantes e QA integrado por rota, incluindo usuários administrativos, PWA, impressão e acessibilidade.
