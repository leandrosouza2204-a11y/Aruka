# Auditoria técnica — Agenda profissional (G0)

06/12/2026. Evidência: inspeção estática do commit `b952f8ab111de62f13d1a6fd9b284071f12282cd`, migrations e código locais. Não foram consultados banco remoto, dados reais, navegador, dispositivos ou PWA; funcionalidade indicada como implementada significa que existe no código, não que foi executada nesta sessão. Sem fetch, sincronismo significa apenas +0/-0 em relação à referência local origin/main. Não foram repetidos testes históricos.

## Mapa do módulo

- Rota `/agenda` em `src/App.jsx`, `ProtectedRoute`, `SubscriptionRoute`, `LegalRoute`, `ProfessionalRoute` e `AppMobileNav`; `src/pages/Agenda.jsx` exporta a página.
- `src/features/agenda/components/`: `AgendaPage`, `AgendaCalendar`, `AgendaEventCard`, `AgendaDetailsModal`, `AgendaFormModal`, `AgendaStudentPicker`, `AgendaTimePicker`, `AgendaWeeklyShareModal`. Modal acessível comum; calendário dia/semana/mês e navegação por período; padrão mobile dia, desktop semana via `matchMedia`.
- `hooks/useAgendaPage.js`: carrega período e alunos, criação/edição, status, cancelamento com confirmação, erro/retry, proteção contra mutações duplicadas na interface e atualização do dashboard. Filtros por vínculo de aluno são no compartilhamento semanal, não um histórico individual.
- `src/services/agendaService.js`: consulta por proprietário e intervalo sobreposto, obtém participantes separadamente; RPCs de criação, atualização, status e cancelamento. `agendaIntroductionService.js` persiste confirmação manual de apresentação. `alunosService` fornece alunos e WhatsApp; seleção de criação usa alunos não inativos; detalhe aponta para `/alunos?alunoId=...&origem=agenda`.
- `utils/agendaDate`, `agendaTime`, `agendaForm`, `agendaMutation`, `studentPicker`, `weeklySharing`, `personalizedMessages`: datas, validações, tratamento de mutação, seleção, mensagens/ICS. Testes unitários ao lado de cada utilitário; scripts de validação em `scripts/validate-cycle-2-*`, `validate-cycle-3-dashboard-agenda*`, `validate-agenda-04*` e hotfixes. Existência de teste não comprova resultado nesta execução.
- Dashboard usa `useDashboardAgenda`, `DashboardTodayAgenda`, `DashboardAnalytics` e utilitários próprios; atalho de novo e deep link para detalhes. O hook da agenda procura o ID somente nos eventos do período carregado; um deep link para outro período pode não abrir o compromisso. Próximos atendimentos e compartilhamento filtram `agendado`, impacto na introdução de `confirmado`.
- Tema: regras de agenda em `src/index.css` e `src/theme/scheduleLightPremium.css`; classes responsivas e modal existente. Avaliação estática desktop/mobile/Light/Dark: há arranjos e estilos específicos, sem validação visual atual; legibilidade real, overflow, abertura de WhatsApp e PWA permanecem inconclusivos. Capturas históricas em `reports/global-light-premium/screenshots/c03` podem contextualizar, mas não são validação desta missão.

## Capacidades atuais

| Capacidade | Classificação | Evidência e limite |
|---|---|---|
| Criar | IMPLEMENTED | Formulário, alunos, tipos, RPC e feedback; recorrência diária/semanal/dias, limitada a 366 |
| Editar | IMPLEMENTED | Ocorrência ou esta e próximas da série; preserva exceções na edição em lote |
| Confirmar presença | NOT_IMPLEMENTED | Sem status confirmado nem registro de resposta do aluno |
| Realização e falta | IMPLEMENTED | Botões para `agendado` e RPC `concluido`/`falta`; não há controle temporal ou trilha de correção |
| Cancelar | IMPLEMENTED | Confirmação, escopo ocorrência ou série e feedback; série cancela também concluídos/faltas, risco funcional |
| Excluir | NOT_IMPLEMENTED | Sem ação ou serviço de exclusão da Agenda; privilégios de DELETE diretos existem, o que não constitui fluxo de UI |
| Reagendar | PARTIALLY_IMPLEMENTED | “Editar ou remarcar” muda data diretamente; ID mantido, sem trilha sucessiva, autor ou motivo |
| Histórico por aluno | PARTIALLY_IMPLEMENTED | Eventos e participantes permitem consulta e detalhe leva ao aluno, mas não há consulta histórica, filtro mensal ou trilha cronológica própria |
| WhatsApp contextual | PARTIALLY_IMPLEMENTED | Compartilhamento semanal por aluno com texto editável, apresentação e ICS; sem modelos específicos de confirmação, remarcação e cancelamento |
| Indicadores | PARTIALLY_IMPLEMENTED | Resumo de hoje/agenda no dashboard; sem taxas operacionais nem ocupação e frequência definidas |

Cancelamento é status e libera intervalo; não há restauração pela UI. RPC de status aceita agendado/concluido/falta para qualquer estado não cancelado, independente do horário; interface só permite volta a agendado, em seguida reclassificação. Não há evidência local de confirmação efetiva, classificação automática ou histórico completo.

## Dados e segurança versionados

`supabase/migrations/20261021001403_professional_agenda.sql` define:

- `agenda_series`: id, proprietário, título/tipo/observações, frequência, intervalo, dias, primeiro início, duração, fuso, término, limite/quantidade, status, request ID e timestamps; checks e unicidade proprietário/request.
- `agenda_compromissos`: id, proprietário, série FK cascade, ocorrência original, título/tipo, início/fim timestamptz, status (`agendado`, `concluido`, `falta`, `cancelado`), observações, exceção, request ID e timestamps. Checks de título/tipo/duração/status e coerência de série; unique (id, proprietário), (série, ocorrência original) e (proprietário, request). Constraint GiST `agenda_no_overlap` impede sobreposição por profissional em intervalo `[inicio,fim)` para todos os estados exceto cancelado; é deferrable.
- `agenda_participantes`: PK compromisso/aluno, FK composta compromisso/proprietário, FK aluno restrict e timestamp. `agenda_excecoes`: série, compromisso, proprietário, ocorrência original, ação modificada/cancelada, timestamps e unicidade série/ocorrência. Não é log append-only; upsert sobrescreve ação.
- Índices proprietário/status/série, intervalo, série/ocorrência, participante proprietário/aluno e exceção proprietário/série. Triggers atualizam timestamps e validam série e ownership de aluno. RLS em todas as quatro tabelas, usando `auth.uid()` e checks de vínculo de aluno/série. RPCs `security invoker` validam usuário e dono; criação tem request ID, edição usa constraint de conflito diferida para lote.
- Authenticated recebe SELECT/INSERT/UPDATE/DELETE direto nas quatro tabelas sob RLS; `20261021153551_agenda_least_privilege_grants.sql` revoga truncate/references/trigger, não o DML. Assim uma regra de negócio apenas na RPC pode ser contornada por DML autorizado. Garantir invariantes no banco é dependência do contrato proposto.
- `20261109002142_agenda_introduction_confirmation.sql`: `agenda_apresentacoes`, chave profissional/aluno, `confirmado_em`, FK para usuário/aluno, RLS por proprietário do aluno, privilégios limitados de leitura/inserção; o ato é confirmação manual do profissional, não prova de entrega.

Série materializa ocorrências. Edição da série usa delta para ocorrências a partir da original, não excepcionadas e não canceladas, inclusive estados finais; cancelamento da série modifica todas não canceladas. Há risco de alterar histórico classificado. Não foi verificado drift nem esquema em produção. Ausência de outras migrations relevantes foi investigada por busca textual; políticas e grants efetivos dependem de estado implantado.

## Comunicação e UX

`AgendaWeeklyShareModal` escolhe aluno e semana atual/próxima, consulta atendimentos agendados, permite editar/copiar, compartilhar texto ou arquivo `.ics`, e abre `https://api.whatsapp.com/send/` com `URLSearchParams`. `brazilPhone` faz validação estrutural brasileira; número ausente/inválido abre sem telefone e orienta escolha manual. Feedback adverte que abertura/cópia não comprovam envio; apresentação só é marcada por ação separada do profissional. Compartilhamento do arquivo depende de APIs do dispositivo e ICS é retrato sem sincronização. Nenhuma mensagem foi enviada.

`src/services/whatsappService.js` é outra implementação: remove caracteres, prefixa 55 quando não começa com 55, usa `encodeURIComponent` e `whatsapp://`, com prompt apenas para número vazio; não valida comprimento/formato. Os dois caminhos divergem. Funcionamento efetivo em desktop, mobile e PWA instalado é INCONCLUSIVE sem teste físico/navegador; fallback de popup depende do ambiente.

Fluxos manuais: operação de status, comunicação e seleção do aluno separadas; ações de status ficam no modal de detalhes. Ausentes histórico, pendências identificadas e mensagens de alteração/cancelamento. Há feedback de sucesso/erro/retry; nomes “Editar ou remarcar” e “Enviar pelo WhatsApp” podem sugerir rastreabilidade ou envio que abertura não comprova, embora o modal explique a limitação. Ocupação não tem disponibilidade versionada identificada nesta auditoria, portanto não deve ser inferida. Datas de exibição usam São Paulo mas `localDateTimeToIso` constrói data no fuso do dispositivo: risco de divergência fora desse fuso.

Contrato, decisões, indicadores, segurança e critérios estão em `docs/missions/aruka-agenda-professional-evolution.md`.

## Refinamento visual pós-publicação

A auditoria do G9.R registra o diagnóstico visual, os cenários dirigidos e as capturas comparativas da versão publicada e do candidato. [Relatório G9.R](g9r/README.md).
