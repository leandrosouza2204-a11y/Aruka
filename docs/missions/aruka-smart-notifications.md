# Aruka Smart Notifications

O Aruka permanece para gerenciamento próprio. O MFit segue em uso para treinos e avaliações. A versão publicada mantém Agenda, Financeiro e check-in periódico e pausa os lembretes pontuais de treino e avaliação física. O PWA passou na validação funcional em desktop e Android. O scheduler e o Web Push aguardam a correção física do seletor de horário de silêncio. A Vercel Hobby permanece sob risco contratual aceito pelo operador, com elegibilidade sem verificação. A migração para Cloudflare foi arquivada e a comercialização permanece adiada por tempo indeterminado. [Estado de execução](../../ARUKA-SMART-NOTIFICATIONS-EXECUTION-STATE.md) · [Publicação e smoke](../../reports/smart-notifications/production-rollout.md)

## Princípios de arquitetura propostos

Eventos de domínio, regras, destinatários e preferências devem ser separados do registro interno e de suas entregas por canal. Leitura, processamento e entrega são estados independentes. IN_APP deve funcionar sem push. WEB_PUSH depende de avaliação de viabilidade e segurança. WHATSAPP é apenas uma extensão futura, sem integração, fila ou credenciais nesta missão.

A identidade deve derivar da sessão autenticada; tabelas expostas devem ter RLS, grants mínimos e índices adequados. Clientes não podem criar eventos arbitrários nem trocar proprietários. Jobs devem ser idempotentes, retomar após interrupção e revalidar origem e prazo antes de criar ou entregar um alerta. Hora de silêncio afeta apenas push. A ativação inicial não deve retroagir indiscriminadamente. Estas diretrizes ainda não são um contrato implementável completo: concluir G1 antes de persistência.

O adaptador futuro de WhatsApp poderá receber um evento, destinatário autorizado, regra, contexto, preferências, chave de idempotência e resultado de tentativas. Consentimento, templates, provedor, webhooks, respostas, custos e opt-out são decisões futuras, sem implementação atual.

## Regras temporais locais em preparação

A implementação pura em `src/features/notifications/timeRules.js` avalia silêncio na zona America/Sao_Paulo, incluindo intervalos atravessando meia-noite, e seleciona apenas a janela mais próxima entre janelas equivalentes já atingidas. Janela com início igual ao fim significa silêncio desativado. A seleção não combina tipos de evento distintos: confirmação e próximo atendimento têm regras e deduplicação separadas. A função não agenda, não persiste e não envia alertas; ativação inicial, revalidação e política de recuperação ainda dependem do contrato G1.

## G1 — contrato inicial de implementação local (2026-12-09)

Destinatário é o profissional autenticado, identificado por `auth.uid()`. O domínio gera eventos internos a partir de fontes confiáveis; cliente não cria notificações nem define resultado de entrega. IN_APP é independente de WEB_PUSH; WHATSAPP é apenas futuro e não gera filas. Leitura, processamento e entrega são estados distintos. Uma aceitação de push não prova visualização.

Identidade da Agenda: proprietário, id imutável da ocorrência, regra e versão temporal `inicio`/`fim`, mais antecedência. Deduplicação persistente por identidade de regra e versão de origem; reagendamento torna anterior obsoleta e confirmação suprime solicitações pendentes. Confirmado ou agendado admite próximo atendimento; somente agendado admite pedido de confirmação; classificação pendente requer fim ultrapassado e status ainda agendado ou confirmado. Cancelado, falta e concluído não geram lembretes futuros. Antes de processamento ou envio, reler origem e comparar identidade, estado e horário. Ao iniciar, considerar apenas eventos futuros; para classificação, somente ocorrências encerradas após ativação. Caso criação ou ativação ocorra dentro de várias janelas da mesma regra, gerar apenas a mais próxima; regras distintas não são colapsadas. Antecedências iniciais configuráveis: confirmação 48 h e reforço 24 h, atendimento 2 h. Classificação após fim; nunca alterar status da Agenda.

Instantes em timestamptz; calendário e silêncio em America/Sao_Paulo. Silêncio inicial 22:00–07:00, limite inicial inclusivo e final exclusivo; horas iguais desativam silêncio. IN_APP não é adiado; push adiado deve ser revalidado e descartado se obsoleto. Deep links apenas caminhos internos permitidos, incluindo `/agenda?compromisso=<uuid>`; a página e RLS tornam destino inexistente ou alheio inacessível.

Notificações têm leitura independente (read_at), categoria, título, corpo e referência; consumidor não altera remetente ou conteúdo. Jobs têm `pending`, `processing`, `completed`, `cancelled`, `failed`, expiração, tentativas e lease de recuperação. Entregas por inscrição têm `pending`, `processing`, `accepted`, `failed`, `cancelled`; accepted significa aceito pelo serviço de push. Limite inicial 5 tentativas, backoff exponencial limitado, classificação 404/410 invalida inscrição; não há entrega simulada. Retenção candidata 90 dias, ainda a validar no QA. Exclusão da conta remove dados por FK.

Preferências por profissional incluem categorias, eventos, antecedências, push e silêncio; default deve ser registrado de modo explícito e editável. RLS e grants por coluna impedem criar notificações, trocar proprietário ou falsificar entregas; inscrições e chaves devem ser privadas ao dono, sem registrar endpoint em logs. Um scheduler global a cada cinco minutos processa lotes limitados; SQL pode gerar IN_APP, e transporte externo só quando houver entrega elegível. Nenhum cron ou Edge Function será ativado remotamente nesta execução.

Vencimento e parcela só podem usar a semântica de fontes financeiras existentes, com revalidação de pagamento e renovação; não inventar cobrança. `data_revisao` é apresentada como última revisão e não prova vencimento futuro. Avaliações futuras e periodicidade de check-in requerem fonte explícita. Ausência de dados não é entrega nem evento. Esses pontos continuam sujeitos a auditoria e testes antes de implementação dos respectivos alertas.

## Persistência local candidata

A migration 20261209130522_smart_notifications_foundation.sql cria notificações, preferências e jobs privados. RLS permite ao proprietário ler e alterar somente estado de leitura/dispensa; inserção de notificação pelo cliente é negada. Preferências são próprias; jobs não estão acessíveis aos papéis de cliente. O código ainda não implementa inscrições, entregas, processamento, retenção efetiva ou integração visual; esta estrutura não é release candidate. A segurança foi testada apenas em Postgres local com auth.uid simulado, não em Auth/PostgREST reais.

## Revisão de segurança local

O predicado profissional foi alinhado à Agenda (`perfis.status=ativo` e admin ou user beta/assinante); a função smart_management tem contrato diferente e não foi reutilizada. A política depende de a sessão conseguir consultar o próprio perfil sob a RLS existente, exigindo QA real. Destinos atualmente aceitam somente `/agenda?compromisso=<uuid>`; expandir por whitelist quando forem implementadas outras rotas. Regras JSON ficam limitadas ao objeto vazio até serem implementadas chaves e limites validados. Timestamps de leitura, dispensa e atualização são gerados pelo banco. Inscrições e entregas continuam pendentes; não há processamento ou transporte.

## Contrato consolidado para implementação local

G1 = PASS. A confirmação inicial, o reforço, a proximidade e a classificação têm defaults de 48 h, 24 h, 2 h e após o encerramento. Zero desativa o horário configurável. O cálculo segue a janela válida mais próxima para confirmação, enquanto proximidade e classificação permanecem independentes. O ID do último reagendamento integra a versão para distinguir retornos ao horário anterior. A ativação fica registrada no primeiro ciclo SQL.

A classificação pendente expira após sete dias. O adiamento interno de uma hora é oferecido na interface, com máximo de sete dias validado no banco. A dispensa e a leitura são irreversíveis pelo cliente. O histórico tem proposta inicial de 90 dias, com execução de retenção a qualificar antes do RC. Inscrições são privadas e associadas à sessão de Auth. Revogar a inscrição cancela suas entregas pendentes. Após troca de conta, o navegador deve criar uma nova inscrição. Uma entrega externa pode repetir após falha ambígua. O resultado do transporte e a leitura seguem independentes.

## Entrega funcional local

A Agenda gera notificação a partir da ocorrência canônica. O processador reserva trabalhos com SKIP LOCKED e protege a conclusão com token de lease. O scheduler SQL é global, a cada cinco minutos. No mesmo ciclo, contratos vigentes geram lembretes pela data canônica e encerramentos automáticos usam os eventos registrados pelo Aruka. A pessoa responsável pode cadastrar check-ins explícitos por aluno. Um contrato vencido não é uma cobrança em atraso.

A central usa notificações persistidas e funciona sem transporte externo. O navegador só solicita permissão mediante ação na tela de preferências. O adaptador de push aceita apenas hosts públicos autorizados e cria payload genérico vinculado à inscrição. O service worker atual recebe o handler pelo importScripts do Workbox. O armazenamento da inscrição fica privado e a associação local é descartada ao mudar de sessão. Leitura, elegibilidade de envio e resultado técnico permanecem independentes.

## Qualificação final local

O operador aprovou o conceito visual da Central apresentado em `42ad0b6`. A primeira confirmação, o reforço e o próximo atendimento aceitam minutos, horas ou dias. O frontend valida a equivalência exata antes de persistir os minutos já usados pelo banco. Zero e a ordem do reforço mantêm as regras vigentes.

Próxima revisão de treino e próxima avaliação física são datas pontuais escolhidas pelo profissional nos detalhes do aluno ou nas preferências. Cada tipo tem versão própria, janela de geração às 9h de São Paulo até o fim da data escolhida e deep link do aluno. O histórico e a situação real de treino e avaliação são independentes. [Contrato e implementação local](../../reports/smart-notifications/monitoring-proposal.md)

O histórico de QA está consolidado nos relatórios da missão. A futura operação do WhatsApp permanece separada da confirmação de atendimento e dos canais em uso. [Contrato de extensão](../../reports/smart-notifications/whatsapp-adapter-contract.md)

## Encerramento local do G9

O conceito da Central e as preferências da Agenda estão aprovados. O acompanhamento ganhou controles compactos e a confirmação compartilhada de remoção. O escopo de código do candidato é `2afe435d1bae26fd4a3af391f21a0bc5a9814727`. As 58 versões do banco de QA permaneceram intactas. [Capturas finais](../../reports/smart-notifications/qualification-visual.md) · [QA integrado](../../reports/smart-notifications/qa-vertical.md)

O operador aceitou o risco residual da atualização automática sob condição de recuperação local validada. A espera do novo controlador continua registrada em uma e duas abas. O fechamento e a reabertura no mesmo perfil recuperaram o build de QA a partir do baseline `35cfe790` e entre dois builds com a orientação assistida. A publicação depende de autorização explícita. A atualização do PWA instalado deve ser validada fisicamente antes da ativação operacional. [PWA](../../reports/smart-notifications/pwa-upgrade.md) · [Plano de publicação](../../reports/smart-notifications/release-readiness.md)
