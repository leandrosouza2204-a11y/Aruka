# ARUKA Global Light Premium — execution state
## Estado vigente — finalização técnica C00/C01

MISSION_STATUS = IN_PROGRESS
C00_TECHNICAL_STATUS = QUALIFIED
C01_TECHNICAL_STATUS = QUALIFIED
C00_VISUAL_STATUS = PENDING_OPERATOR_REVIEW
C01_VISUAL_STATUS = PENDING_OPERATOR_REVIEW
CONTINUATION_STATUS = AWAITING_OPERATOR_REVIEW
NEXT_CYCLE = C02 (somente após aprovação visual)
PUBLICATION_AUTHORIZATION = PENDING_AUTHORIZATION
CHECKPOINT_COMMIT = PENDING (git add negado: diretório de metadados Git protegido; nenhuma alteração staged)
DATABASE_CHANGE_STATUS = NONE (schema e dados de negócio)
INFRASTRUCTURE_CHANGE_STATUS = NONE
ADDITIONAL_RECURRING_COST = R$ 0,00

### Gates e evidências vigentes

- DASHBOARD_LIGHT_PREMIUM_STATUS = PASS para os estados e interações testados; aprovação visual definitiva pendente.
- DARK_PREMIUM_REGRESSION_STATUS = PASS com cobertura proporcional: comparação anterior de estilos computados em 12 seletores e cenários complementares, sem comparação integral de pixels.
- DASHBOARD_FUNCTIONAL_REGRESSION_STATUS = PASS para equivalência dos cenários testados nos dois temas; achado independente registrado abaixo.
- THEME_PREFERENCE_PERSISTENCE = PASS: light após fechamento e reabertura do Chrome com o mesmo perfil; dark após alternância e reload. Testes anteriores cobrem nova aba, logout/login e marcador versionado.
- Loading e erro principal observados nos dois temas por atraso das chamadas REST locais e flag local existente. Após remover a flag, recarga recuperou os dados nos dois temas.
- Skeleton = NOT_APPLICABLE: o Dashboard atual não renderiza DashboardTodayAgenda, único componente com skeleton encontrado.
- Tooltip nativo do gráfico, expansão da fila, alteração do período, semana anterior/hoje e abertura e fechamento do modal de check-in: exercitados nos dois temas com resultados equivalentes e dados sintéticos.
- Achado funcional independente, fora do diff visual: sob falha controlada de alunos, o botão “Tentar novamente” iniciou nova carga mas o erro voltou em ambos os temas; consultas separadas funcionaram e recarga recuperou o Dashboard. A causa e sua existência antes do diff não foram estabelecidas. Não foi modificado neste ciclo; investigar separadamente.
- Resultados em reports/global-light-premium/screenshots/c00-c01/results.json; capturas e índice anteriores preservados. QA complementar em scripts/validate-global-light-complementary.mjs.
- BUILD_STATUS = PASS (candidato de aplicação inalterado desde o build anterior); LINT_STATUS = PASS; 17 testes de domínio e regressão anterior de navegador preservados.

Limites: Dark comparado por amostra representativa; cenários funcionais não constituem auditoria financeira ou contratual. O resultado técnico não substitui a homologação visual do operador.

### Backlog C02

Remover azul legado do item ativo da barra inferior e uniformizar ícone, texto, borda e fundo em dourado; corrigir ícone azul/texto dourado da sidebar; avaliar sidebar e cabeçalho escuros no Light; homologar menu Mais nos dois temas; avaliar contraste das barras de rolagem. Não executar antes da aprovação visual.

## Histórico de execução (estados abaixo são históricos, substituídos pelo estado vigente acima)

MISSION_STATUS = IN_PROGRESS
C00_STATUS = IN_PROGRESS
C01_STATUS = IN_PROGRESS
C02–C10_STATUS = PENDING
C00_TECHNICAL_STATUS = IN_PROGRESS
C01_TECHNICAL_STATUS = IN_PROGRESS
C00_VISUAL_STATUS = PENDING
C01_VISUAL_STATUS = PENDING
PUBLICATION_AUTHORIZATION = PENDING_AUTHORIZATION
NEXT_CYCLE = C02 (somente após aprovação visual de C00 e C01)

## Preflight

Em 2026-12-02, fetch origin concluído; baseline origin/main e main local em 3ca0cbdcece445ff31eb9ecf58d2fde062a9d395. Branch feat/global-light-premium, worktree C:/Projetos/ConsultoriaFitness/.dashboard-qa/global-light-premium. Repositório principal permanece em fix/post-release-critical-hotfix, com References/ e reports/post-release-hotfix/screenshots/ não rastreados preservados. Worktree Dark em .dashboard-qa/global-dark-premium, branch docs/dark-premium-hotfix-02-publication, commit 6143498: registro documental local do deployment e merge #179; não publicado. Consulta CIM de processos negada; Docker mostra serviços locais ativos, preservados.

## Diagnóstico e implementação parcial

ThemeProvider atualiza body[data-theme] imediatamente, armazena preferência em localStorage e usa migração versionada existente. dashboardAnalytics.css definia --a-bg, --a-panel, --a-text etc. sempre escuros e também impunha cores escuras fixas a componentes e navegação independentemente do tema. Isso explica o Dashboard escuro sob light. Alterada apenas a folha do Dashboard: regras de navegação escura condicionadas a dark e camada preliminar de tokens e overrides light, mantendo a migração e os cálculos intactos. A cobertura visual ainda não foi confirmada; não considerar implementação completa.

## Evidência e gates

- WORKSPACE_PREFLIGHT_STATUS: PARTIAL (CIM negado; estado VS Code não verificado além do Git no workspace).
- BASELINE_STATUS: PASS (fetch e origin/main).
- THEME_ARCHITECTURE_STATUS: IN_PROGRESS.
- LIGHT_DESIGN_SYSTEM_STATUS / DASHBOARD_LIGHT_PREMIUM_STATUS: IN_PROGRESS.
- DASHBOARD_DARK_PREMIUM_STATUS / DARK_PREMIUM_REGRESSION_STATUS: PENDING.
- DASHBOARD_THEME_SWITCH_STATUS / DASHBOARD_RESPONSIVENESS_STATUS: PENDING.
- DASHBOARD_FUNCTIONAL_REGRESSION_STATUS: PARTIAL (testes unitários existentes).
- THEME_PREFERENCE_PERSISTENCE / HOTFIX_02_MIGRATION_REGRESSION_STATUS: PARTIAL (testes unitários existentes; browser e logout/login pendentes).
- LINT_STATUS: PASS (npm.cmd run lint).
- BUILD_STATUS: PASS (npm.cmd run build).
- TARGETED_TEST_STATUS: PARTIAL (17 testes em src/theme/*.test.js, dashboard/utils/*.test.js e dashboard/hooks/useDashboardPage.test.js passaram; teste específico de alternância visual ainda falta).
- VISUAL_EVIDENCE_STATUS: PENDING.
- DATABASE_CHANGE_STATUS: NONE; INFRASTRUCTURE_CHANGE_STATUS: NONE; ADDITIONIONAL_RECURRING_COST: R$ 0,00.

Preview iniciado em http://127.0.0.1:5181/ com Vite e configuração existente cujo destino é 127.0.0.1:54321. Disponibilidade depende da sessão do processo; autenticação e dados sintéticos não foram validados nesta execução. Não há índice ou capturas desta missão ainda.

## Próximo gate

Verificar ambiente QA sintético e autenticação sem expor credenciais; capturar aplicação real nos dois temas, inclusive vazios e gráficos, testar alternância imediata e persistência, avaliar 1920/1440/1366/1024/768/390/320 e completar overrides com base nas evidências. Adicionar regressão específica do Dashboard e repetir testes proporcionais. Criar índice HTML, registrar resultados e commit checkpoint local após QA. Não iniciar C02 nem publicar.

CONTINUATION_STATUS = CONTINUE_REQUIRED / SESSION_BOUNDARY


## Continuação C00/C01 — 2026-12-02

A entrada anterior é histórica; esta seção registra o estado mais recente. A paleta semântica reutilizável está em `src/theme/lightPremium.css`, carregada por `src/main.jsx`; os componentes aderem explicitamente. O Dashboard mapeia esses tokens para suas variáveis locais em `dashboardAnalytics.css`, sem aplicar o visual a módulos futuros. Fundo #f5f4f0, superfície #fff, superfície secundária #f0eee9, borda #e1ded6, texto #17202e, secundário #596473, dourado de ação #c69b49 e dourado de texto #85611f; estados, foco, gráficos, overlay e scrollbar também possuem tokens. Em 320 px, o texto dos indicadores light foi reduzido para manter o valor sintético em uma linha.

O QA executou a aplicação real no Chrome local, com usuário sintético `qa.local@aruka.test` e API em 127.0.0.1:54321. O convite de instalação foi dispensado para as capturas. O teste `scripts/validate-global-light-dashboard.mjs` verificou default dark em perfil novo; alternância dark/light/dark pelo menu; estilos computados de fundo, superfície, texto e seletor; manutenção dos seis valores de KPI; reload em ambos os temas; preferência light após logout/login e nova aba; e versão da migração `1`. A baseline Dark foi aplicada no mesmo DOM, dados e viewport e comparada com o candidato em 12 seletores representativos, para background, texto, borda e sombra; comparação amostral, não comparação pixel a pixel integral. As larguras 1920, 1440, 1366, 1024, 768, 390 e 320 não tiveram overflow horizontal de documento. As capturas em 1440, 390 e 320 foram inspecionadas; o teste garante que o valor financeiro no card em 320 permanece em uma linha. A comparação de KPI não substitui uma auditoria funcional integral.

Gates atualizados:
- WORKSPACE_PREFLIGHT_STATUS = PASS, com limitação não bloqueante de consulta CIM e seleção visual do VS Code não verificada; processos disponíveis inspecionados sem elevação.
- BASELINE_STATUS = PASS; THEME_ARCHITECTURE_STATUS = PASS.
- LIGHT_DESIGN_SYSTEM_STATUS = PASS para tokens e escopo do Dashboard; DASHBOARD_LIGHT_PREMIUM_STATUS = PARTIAL até revisão dos estados não exercitados.
- DASHBOARD_DARK_PREMIUM_STATUS = PASS para elementos amostrados; DARK_PREMIUM_REGRESSION_STATUS = PARTIAL, sem comparação integral de pixels.
- DASHBOARD_THEME_SWITCH_STATUS = PASS; DASHBOARD_RESPONSIVENESS_STATUS = PASS para overflow de documento e telas capturadas.
- DASHBOARD_FUNCTIONAL_REGRESSION_STATUS = PARTIAL (KPIs idênticos, testes de domínio anteriores; demais interações não exaustivas).
- THEME_PREFERENCE_PERSISTENCE = PASS para reload, nova aba e logout/login; reinício completo do processo do navegador não testado.
- HOTFIX_02_MIGRATION_REGRESSION_STATUS = PASS para testes unitários existentes e marcador mantido no fluxo de login.
- LINT_STATUS = PASS; BUILD_STATUS = PASS; TARGETED_TEST_STATUS = PASS para 17 testes unitários e a regressão no navegador descrita acima.
- VISUAL_EVIDENCE_STATUS = PASS para o conjunto solicitado; operador ainda não avaliou.
- DATABASE_CHANGE_STATUS = NONE para dados de negócio e schema; INFRASTRUCTURE_CHANGE_STATUS = NONE; ADDITIONAL_RECURRING_COST = R$ 0,00.

Evidências em `reports/global-light-premium/screenshots/c00-c01/index.html`; `results.json` registra valores e dimensões. As capturas de gráficos, agenda e estado vazio são recortes da aplicação real; estado vazio gerado pelo filtro de data sem escrita no banco. Preview `http://127.0.0.1:5181/`; credencial sintética local está no arquivo ignorado `.env.qa.local` do repositório principal, e não foi incluída nas evidências. O servidor é um processo local e pode não sobreviver à sessão.

Limitações: estados de erro e loading, modais e todos os detalhes interativos não foram exercitados exaustivamente; reinício completo do navegador não foi testado. Comparação Dark restrita a estilos computados de elementos representativos; demais larguras apenas verificadas por overflow. Sem aprovação visual do operador. Não iniciar C02 nem publicar.

C00_TECHNICAL_STATUS = IN_PROGRESS
C01_TECHNICAL_STATUS = IN_PROGRESS
C00_VISUAL_STATUS = PENDING_OPERATOR_REVIEW
C01_VISUAL_STATUS = PENDING_OPERATOR_REVIEW
MISSION_STATUS = IN_PROGRESS
CONTINUATION_STATUS = CONTINUE_REQUIRED / SESSION_BOUNDARY
PUBLICATION_AUTHORIZATION = PENDING_AUTHORIZATION
NEXT_CYCLE = C02 (após os gates técnicos restantes e aprovação visual)
CHECKPOINT_COMMIT = PENDING (condicionado à conclusão dos gates técnicos)
NEXT_ACTION = Exercitar loading, erros, modais e reinício completo do navegador; completar comparação Dark e regressão funcional conforme escopo, atualizar gates e então criar checkpoint local.
