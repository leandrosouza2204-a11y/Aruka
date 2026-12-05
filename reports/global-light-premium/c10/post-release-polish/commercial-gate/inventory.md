# Auditoria dos assets comerciais — P7.R.9

As dez imagens abaixo são referenciadas por `src/pages/LandingPage.jsx`; todas foram substituídas por capturas reais da aplicação local, com respostas de leitura sintéticas interceptadas no navegador. A autenticação usou a conta técnica local; nenhuma escrita foi encaminhada ao banco. Os indicadores foram calculados pela aplicação com os dados da fixture comercial. O arquivo `landing-candidate-mobile.webp` em `final-residual/` é uma captura intermediária interna com loading, não referenciada pela landing e não usada como asset.

| Asset | Uso | Tema / viewport | Resultado |
| --- | --- | --- | --- |
| dashboard-light-desktop.webp | Hero e comparação | Light / 1440x900 | Substituído; carregado |
| dashboard-dark-desktop.webp | Hero e comparação | Dark / 1440x900 | Substituído; carregado |
| dashboard-light-mobile.webp | Mockup e comparação | Light / 390x844 | Substituído; cinco destinos |
| dashboard-dark-mobile.webp | Mockup e comparação | Dark / 390x844 | Substituído; cinco destinos |
| students-light.webp | Seletor Alunos | Light / 1440x900 | Substituído; seis alunos fictícios filtrados |
| schedule-light.webp | Seletor Agenda | Light / 1440x900 | Substituído; compromissos fictícios |
| workouts-light.webp | Seletor Treinos | Light / 1440x900 | Substituído; editor real sem gravação |
| assessments-light.webp | Seletor Avaliações | Light / 1440x900 | Substituído; medidas fictícias calculadas |
| management-light.webp | Seletor Gestão | Light / 1440x900 | Substituído; locais fictícios |
| finance-light.webp | Seletor Financeiro | Light / recorte 1165x650 | Substituído; valores calculados pela aplicação |

TECHNICAL_QA_FIXTURE permanece intacta. COMMERCIAL_DEMO_FIXTURE é definida em `demo-fixture.mjs` e servida somente ao navegador por `demo-capture.mjs`; respostas de escrita são bloqueadas. Os dados incluem 24 alunos fictícios, planos, contratos, pagamentos, treinos, avaliações e compromissos. Instalação PWA física e validação manual autenticada pelo operador seguem pendentes após release.

Em P7.R.9, duas datas de pagamento da fixture comercial foram corrigidas e somente os quatro dashboards e o Financeiro foram recapturados. O histórico, a explicação dos escopos e a classificação dos arquivos locais estão em [financial-review.md](financial-review.md); a recaptura está registrada em `financial-recapture-results.json`.
