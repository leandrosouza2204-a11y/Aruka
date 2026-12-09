# Aruka — Agenda Professional Evolution

G1 aprovado com refinamentos em 06/12/2026. A auditoria e suas evidências estão em [relatório técnico](../../reports/agenda-professional-evolution/auditoria.md); o estado retomável está em [execution state](../../ARUKA-AGENDA-PROFESSIONAL-EVOLUTION-EXECUTION-STATE.md).

A publicação funcional, o refinamento visual, a validação física e o cleanup estão consolidados no [relatório final](../../reports/agenda-professional-evolution/relatorio-final.md).

## Refinamentos aprovados — contrato vigente

- G2–G8 estão autorizados localmente; G9 e produção exigem autorização específica. G0 permanece inspeção estática, sem validação visual ou remota inferida.
- `confirmado` registra resposta efetiva do aluno pelo profissional com origem, autor e instante. Não criar segundo estado interno. Realização exige agora >= início; falta agora >= fim; confirmação exige fim > agora, usando relógio do banco. Cancelamento em qualquer horário não sobrescreve estados finais. Correção explícita de qualquer estado final requer motivo e trilha; reabertura verifica conflito.
- Lotes de edição/cancelamento afetam somente ocorrências futuras (`inicio > agora`), não finais e sem exceção; preservar passados, em curso e exceções. Prévia com contagens e escopo deve ser revalidada transacionalmente, rejeitando mudança do conjunto.
- Remarcação mantém ID, grava evento append-only idempotente na mesma transação e verifica concorrência. Mudança real de horário de confirmado retorna a agendado, preservando a confirmação anterior; título/observação não invalidam confirmação. Não modificar estados finais sem correção.
- WhatsApp usa os modelos aprovados na instrução de implementação, revisão editável e ação “Preparar mensagem no WhatsApp”; persistir cancelamento/remarcação antes da comunicação, sem inferir envio. Incluir confirmado em próximos atendimentos e compartilhamento.
- Indicadores seguem as definições abaixo; ausência de capacidade implica ocupação indisponível. Frequência observada são aulas realizadas no período; duração prevista não é tempo efetivamente trabalhado. Em grupos, status é coletivo, não prova de presença individual; evolução futura `INDIVIDUAL_GROUP_ATTENDANCE` fica fora do escopo.
- Banco deve impedir bypass por DML direto, com ownership, RLS, transação, idempotência e segurança de definer se necessário; ensaio isolado obrigatório. Planejar compatibilidade de versões antigas de frontend/PWA e deploy automático da main; não alterar produção.

A proposta original abaixo permanece como histórico; onde houver divergência, aplicam-se os refinamentos aprovados acima.

## Objetivo e limites

Evoluir a agenda profissional existente para gestão de atendimentos, histórico e comunicação contextual manual, mantendo recorrência, compartilhamento e identidade visual. Sem agendamento pelo aluno, disparos automáticos, serviço pago ou custo recorrente adicional proposto (R$ 0,00). Não há garantia de custo futuro de infraestrutura sob qualquer volume. G0 e G1 são auditoria e proposta; decisões abaixo aguardam aprovação.

## Ciclo de vida proposto

Reutilizar `agendado`, `concluido`, `falta`, `cancelado`; apresentar `concluido` como realizado. Acrescentar `confirmado` somente para confirmação registrada explicitamente pelo profissional como recebida do aluno, com origem e instante; preparação/abertura de WhatsApp não confirma nada. Confirmação operacional do profissional, se necessária, é metadado distinto e não representa concordância do aluno. Não retroinferir confirmações antigas.

| De | Para permitido | Condição proposta |
|---|---|---|
| agendado | confirmado, concluido, falta, cancelado | Ação explícita; concluído/falta somente após início, sujeita à decisão do operador |
| confirmado | agendado, concluido, falta, cancelado | Reversão de confirmação ou classificação explícita |
| concluido, falta | agendado | Correção explícita com motivo e trilha; então nova classificação |
| cancelado | agendado | Apenas correção explícita, com motivo e nova verificação de conflito |

Transições diretas entre concluído e falta e alterações silenciosas de estados finais são proibidas; eventual reabertura de cancelado precisa de controle transacional. Alterações em lote não devem modificar classificações finais. Um horário passado com `fim <= agora` e estado agendado ou confirmado é **pendente de classificação**, calculado e não um status novo. Nunca classificar automaticamente. Atendimento com vários alunos tem hoje status único por compromisso; presenças individuais divergentes exigem decisão e modelo adicional, não devem ser inventadas.

## Reagendamento e histórico

Recomendação: manter o mesmo ID da ocorrência e gravar evento imutável em tabela própria, na mesma transação que altera início/fim. Evento contém profissional/autor, compromisso, timestamp, início e fim anteriores e novos, motivo opcional e chave idempotente; índices por proprietário, compromisso e data. Snapshot antes/depois e bloqueio otimista ou linha bloqueada evitam perda concorrente; constraint de intervalo continua a arbitrar conflitos. Remarcações sucessivas geram eventos distintos. Edição de título/observações não é remarcação; mudanças de data/hora passam por operação explícita com histórico, inclusive edição em série, gerando evento por ocorrência afetada e preservando exceções. Lote deve falhar integralmente em conflito e não alterar passado classificado. Uma ocorrência conta uma única aula no mês do horário atual; evento conta no mês em que a alteração ocorreu, exibindo origem e destino. Dados anteriores ao início da trilha são desconhecidos, não reconstruídos como fatos.

Alternativa considerada: cancelar original e criar substituto vinculado. Preserva registros, mas exige cadeia, deduplicação e regras complexas entre meses; preferir ID estável. `ocorrencia_original` e `agenda_excecoes` não registram todas as mudanças nem horários anteriores sucessivos.

Histórico por aluno: entrada principal no detalhe do aluno e acesso contextual nos detalhes da Agenda, ambos à mesma consulta; mês anterior/próximo, resumo, filtros de estado, cronologia por horário atual e detalhes/eventos ordenados por momento, exibindo datas de origem e destino. Participações são contadas por aluno e ID do compromisso; um atendimento coletivo conta uma vez para cada aluno e uma vez para o profissional. Sem prometer presença individual enquanto o status for compartilhado. Consultar `agenda_participantes` por proprietário/aluno e juntar compromissos sob RLS; paginar e separar eventos de remarcação ocorridos no mês, mesmo quando a aula migrou de mês.

## Contrato de indicadores proposto

Referência: mês civil em `America/Sao_Paulo`, intervalo [início, início do próximo mês); considerar `tipo=atendimento` e início atual da ocorrência no mês, exceto eventos de remarcação. Situação é um retrato no momento da consulta; alterações posteriores podem mudar meses anteriores. Por aluno restringir aos participantes. Valores só são mostrados após consulta completa; erro ou dados indisponíveis = indisponível, nunca zero. Contagens com consulta bem-sucedida e conjunto vazio = 0; razão com denominador zero = `—`.

| Indicador | Numerador / definição | Denominador e tratamento |
|---|---|---|
| Previstas | Número de IDs com agendado, confirmado, concluido ou falta, inclusive futuros | Contagem sem denominador; exclui cancelado. Reagendada aparece só no mês do início atual |
| Realizadas | IDs `concluido` | Contagem; exclui demais estados, inclusive futuros não classificados |
| Faltas | IDs `falta` | Contagem; exclui demais estados |
| Cancelamentos | IDs `cancelado` pelo início atual no período | Contagem separada, incluindo futuros; não entram nas demais razões |
| Pendentes | IDs agendado/confirmado com fim <= instante da consulta | Contagem; exclui futuro/em curso, finais e cancelados |
| Reagendamentos | Eventos de remarcação com timestamp no mês | Contagem de eventos, não de aulas; pode exceder aulas; histórico pré-trilha é desconhecido |
| Realização | Realizadas com fim <= agora | Previstas com fim <= agora, incluídos pendentes; exclui cancelados e futuros/em curso. 100 × numerador/denominador |
| Presença observada | Realizadas com fim <= agora | Realizadas + faltas com fim <= agora; exclui pendentes, cancelados e futuros/em curso. 100 × numerador/denominador |
| Ocupação | Minutos de atendimentos não cancelados sobrepostos à disponibilidade definida, união dos intervalos | Minutos de disponibilidade profissional no período; cortar intervalos nas fronteiras; exclui indisponibilidade da capacidade. Sem disponibilidade confiável, `—`, não inferir jornada nem tratar ausência como 0 |

Contagens de realizados/faltas pressupõem transições temporais aprovadas; inconsistências legadas futuras devem ser sinalizadas e excluídas das taxas até correção. Para ocupação, horários futuros podem compor projeção claramente identificada; passado e futuro não devem ser misturados sem rótulo. Frequência observada = realizadas no período ou por semana observada explicitamente definida; adesão contratada permanece indisponível sem meta contratual confiável.

## WhatsApp

Reutilizar modal de compartilhamento e validação `brazilPhone`, extraindo funções comuns após testes; número inválido/ausente permite copiar e selecionar destinatário manualmente, sem prometer que a validação confirma existência no WhatsApp. Mensagem editável antes de abrir link, `URLSearchParams`, feedback de abertura incerta; envio, entrega, leitura e confirmação não são inferidos. Uma ação por destinatário, inclusive em atendimentos coletivos. Datas em português e horário da agenda; nome profissional apenas se disponível.

- Confirmação: “Olá, {nome}! Nossa aula está prevista para {data}, às {horário}. Você pode confirmar sua presença? {profissional}”
- Reagendamento: “Olá, {nome}! Nossa aula de {data anterior}, às {horário anterior}, foi reagendada para {data nova}, às {horário novo}. Pode confirmar? {profissional}”
- Cancelamento: “Olá, {nome}! Nossa aula de {data}, às {horário}, foi cancelada. Podemos combinar outro horário. {profissional}”

Remarcar/cancelar primeiro e oferecer mensagem após sucesso; fechar o modal não altera a operação. A mensagem de apresentação atual é marcada como enviada apenas mediante ação manual explícita, não prova de entrega.

## Arquitetura, dados e segurança

Necessária migration para `confirmado` e trilha durável; somente proposta. Ampliar constraint de status de maneira retrocompatível, rever consumidores que filtram apenas `agendado`, criar eventos com FK composta de proprietário, RLS por `auth.uid()`, índices de consulta e privilégios mínimos. Alterações de status/remarcação por operações transacionais verificando proprietário, alunos, transições, conflitos, concorrência e idempotência. Hoje authenticated possui INSERT/UPDATE/DELETE direto nas tabelas sob RLS; alterar somente RPC não impede bypass. Fechar esse caminho cuidadosamente, por desenho de privilégios/RPC ou triggers que garantam invariantes para todas as escritas, sem criar bypass RLS; avaliar consumidores legítimos antes de revogar permissões. Corrigir também cancelamento de série, hoje capaz de sobrescrever estados finais. Não projetar histórico anterior como completo; conservar dados, `ocorrencia_original`, séries e exceções.

Plano de migração futuro: inventariar estado real e dados legados com consulta autorizada somente leitura; ensaiar em ambiente isolado, expandir esquema compatível, atualizar leitores/escritores coordenadamente, validar RLS com dois profissionais, anon, aluno cruzado, acesso direto, simultaneidade, replays, conflitos, recorrência e rollback. Implantação somente após G8 e autorização específica. Recuperação: backup verificado, procedimento reversível de aplicação e restauração ensaiada; após novos estados/eventos, não remover constraint/tabela sem preservar e reconciliar dados. Não aplicar migration nesta etapa. `localDateTimeToIso` depende do fuso do dispositivo enquanto exibição usa São Paulo: testar e corrigir em implementação futura.

## Gates e aceite

| Gate | Aceite resumido | Estado |
|---|---|---|
| G0 | Inventário e lacunas sustentados por código/migrations; limites de verificação declarados | Concluído por inspeção local |
| G1 | Contrato e refinamentos aprovados | Concluído |
| G2 | Estados, correções e pendências transacionais e isolados testados | Aprovado no QA local |
| G3 | Remarcação atômica, histórico sucessivo, série e concorrência sem duplicidade | Aprovado no QA local |
| G4 | Mensagens editáveis, telefone e abertura manual sem inferir envio | Aprovado no QA local |
| G5 | Histórico e indicadores conforme fórmulas, filtros e dados ausentes | Aprovado no QA local |
| G6 | Integração responsiva Light/Dark preservando Global Premium | Aprovado no QA local |
| G7 | QA sintético funcional, fuso, RLS, conflitos e regressões relevantes | Aprovado no QA local |
| G8 | Release candidate preparado em checkpoint local | Aprovado, candidato `d8f90d32` |
| G9 | Publicação autorizada e validação física | Aprovado, PRs #187 e #188 e checklist físico consolidado em G9.17 |
| G10 | Evidências, encerramento e cleanup preservando worktrees independentes | Evidências e cleanup concluídos. CI documental, deployment e sincronização registrados no PR de encerramento |

## Decisões para aprovação

1. Significado de `confirmado`: registro pelo profissional de resposta efetiva do aluno, sem integração automática; confirmação interna separada.
2. Reabertura de cancelados e exigência de motivo para correção; bloqueio de classificação antes do início.
3. Política de cancelamento de série preservando ocorrências finais e tratamento de recorrências e alterações em lote.
4. Identidade estável, eventos transacionais, motivo opcional e regras mensais propostas.
5. Fórmulas, mês da ocorrência atual, tratamento de ocupação sem disponibilidade, e limitações de aulas coletivas.
6. Rascunhos manuais e seleção de destinatário quando telefone inválido; sem registrar envio automático.
7. Estratégia de migration, fechamento de bypass por escrita direta e validação de produção futura separada.

As decisões acima registram a proposta original. Os refinamentos aprovados e o estado de execução orientam a implementação atual.

## Compatibilidade para qualificação de release

| Frontend | Banco | Comportamento esperado |
|---|---|---|
| Anterior | Anterior | Fluxos da baseline G0. |
| Anterior | Revisado | O banco mantém leitura e criação. O frontend anterior pode omitir `confirmado` em listas de próximos atendimentos. Edição, status e cancelamento legados são recusados. O PWA precisa atualizar para recuperar essas ações. |
| Revisado | Anterior | Leitura e criação mantêm o contrato. Ações protegidas e histórico sinalizam indisponibilidade enquanto os novos RPCs estiverem ausentes. |
| Revisado | Revisado | Operações protegidas, trilha e histórico individual aprovados no smoke da instância isolada. |

Na qualificação local, a liberação de leitura e criação e a recusa das mutações legadas foram verificadas no banco revisado. A ausência de RPCs novos foi simulada com `PGRST202` no gateway do Chrome. A falha do cancelamento preservou o status e encerrou a ação antes da comunicação. O teste passou sem escrita alternativa. O histórico exibiu a falha, manteve os indicadores ocultos e permitiu recuperar com nova consulta. A combinação frontend anterior e banco anterior permanece documentada na auditoria G0.

O ensaio de atualização do PWA em Chrome carregou o bundle anterior (`b952f8a`) sob seu service worker, aceitou a confirmação nativa de atualização e conferiu o novo bundle sob controle do service worker. A sessão permaneceu autenticada com um único login por senha e abriu o deep link de um atendimento sintético. A validação em aplicativo instalado no aparelho integra G9.

Para G9, reservar uma janela coordenada e verificar antecipadamente que o deploy automático tem condições de terminar dentro dela. Durante a janela, comunicar a suspensão temporária de alterações na Agenda e orientar usuários do PWA a fechar e reabrir o aplicativo após a atualização. Aplicar a migration autorizada, confirmar exposição e grants dos novos RPCs e somente então liberar a integração do frontend na main. Verificar a criação, edição, confirmação, cancelamento, reagendamento, histórico e o acesso independente de dois profissionais no ambiente aprovado. Conferir a atualização de um cliente PWA já instalado e de uma sessão que permaneceu aberta.

Interromper a liberação se a migration falhar, se uma operação revogada continuar acessível, se houver perda de histórico ou se clientes atualizados não conseguirem usar a Agenda. Preservar a trilha e os estados novos durante a recuperação. Tratar a correção do banco como uma migration aditiva e retomar com um frontend compatível. A volta do frontend anterior isoladamente mantém as incompatibilidades descritas na matriz.

### Validação física após autorização

- Antes da janela, verificar a versão do schema no destino autorizado e a capacidade de recuperação a partir do backup previsto no procedimento de publicação.
- Após a migration, verificar a disponibilidade das novas assinaturas, a recusa das mutações legadas e o isolamento entre dois profissionais de teste. Liberar o frontend depois dessas verificações.
- No desktop e no celular, testar calendário, detalhes, confirmação, edição, cancelamento e histórico em Light e Dark. No celular, verificar volta à tela anterior, áreas seguras, teclado e rolagem dos modais.
- Em cliente PWA previamente instalado e com sessão ativa, aceitar a atualização, reabrir o aplicativo, verificar a sessão e abrir um deep link da Agenda. Repetir em uma aba que tenha permanecido aberta durante a atualização.
- Preparar uma mensagem sintética, verificar o contexto e o destinatário e encerrar o teste antes do envio.
