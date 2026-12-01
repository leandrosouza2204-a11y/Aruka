# Aruka Global Dark Premium — estado da execução

- MISSION_STATUS: IN_PROGRESS. CURRENT_GATE: D2. BASELINE_COMMIT: 8f2fe105ef2d1d21385c28d45c71f8dccf7460e2. Branch: feat/global-dark-premium.
- D0: operador confirmou 28/28 validações em produção e reconciliação histórica. Hotfix anterior concluído, auditoria encerrada com cobertura parcial e impacto adicional desconhecido. A causa do login duplicado permanece desconhecida.
- D1: rotas profissionais identificadas em App.jsx — Dashboard, Agenda, Alunos, Financeiro, Planos, Gestão Inteligente, Avaliações, Treinos, Exercícios, Contato, Administração, Logs e Alterar senha. Login e recuperação são rotas de acesso. Área do aluno e documentos legais permanecem no escopo existente.
- D2: implementação inicial de configuração compartilhada da navegação e agrupamento desktop/mobile. A qualificação visual e as demais telas permanecem pendentes. Dashboard usa superfícies #0b1019, #151e2c, borda #283344, texto #f1f5f9 e texto secundário #a6b5c8.
- Validação incremental: dois testes da configuração de navegação e lint dos arquivos alterados passaram. Build de produção passou. Ainda faltam QA autenticado, evidências visuais, responsividade e validação das rotas. A sidebar recolhida precisa ser investigada, pois o controle atual abre o menu da conta.
- PUBLICATION_AUTHORIZATION: PENDING_AUTHORIZATION. DATABASE_CHANGE_STATUS: NONE. INFRASTRUCTURE_CHANGE_STATUS: NONE. ADDITIONAL_RECURRING_COST: R$ 0,00.
- NEXT_ACTION: validar a navegação autenticada e avançar no design system e nas rotas profissionais, preservando preferências de tema e funcionalidades.
