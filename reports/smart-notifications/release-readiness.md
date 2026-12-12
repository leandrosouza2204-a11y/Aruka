# Prontidão local e futura publicação

A publicação depende de autorização explícita. O trabalho desta fase usa apenas o worktree da missão e a stack Docker sintética. Não houve alteração de plano nem contratação. Revalidar as cotas Free da organização antes de ativar. As evidências anteriores registram 6 de 500.000 invocações no período informado. Um ciclo de cinco minutos corresponde a 8.928 ciclos em 31 dias. Mesmo com uma invocação em cada ciclo, a estimativa seria 1,7856% da cota informada, antes do uso de outras funções. A central interna roda em SQL e o transporte só é acionado se houver entrega elegível.

| Frontend | Banco | Comportamento esperado |
| --- | --- | --- |
| Anterior | Anterior | Referência existente |
| Anterior | Novo | Módulos atuais seguem a cadeia publicada. Scheduler exige operação separada |
| Novo | Anterior | Central e preferências exibem erro recuperável. Os módulos existentes conservam suas rotas |
| Novo | Novo | Central, Agenda, contratos, parcelas e check-ins disponíveis conforme a execução do scheduler |
| PWA instalado em versão anterior | Novo | O fluxo de confirmação apresentou falha intermitente em QA com duas abas. A qualificação depende da investigação e de novos ensaios entre os builds exatos |
| Novo | Novo, scheduler desabilitado | Consulta e alterações de estado disponíveis sobre o histórico já gerado |
| Novo | Novo, scheduler ativo | Lote recorrente de 100 por domínio. Web Push exige configuração e ativação específicas |

Na janela autorizada, conferir HEAD e cadeia remota, revalidar cotas e realizar backup proporcional de schema e dos dados afetados. Executar dry-run, PR e CI conforme o fluxo habitual. Aplicar primeiro as migrations, publicar o frontend e validar a central com o scheduler desativado. Ensaiar desligamento, sem substituir ou restaurar dados financeiros. Ativar o job SQL com `supabase/operations/smart_notifications_schedule.sql` depois do smoke.

Para Web Push, publicar a Edge Function somente após qualificação no runtime de destino. Configurar VAPID no servidor, com somente a chave pública no bundle, e as duas entradas de Vault previstas em `supabase/operations/smart_notifications_enable_push.sql`. Confirmar que os logs não contêm endpoints ou chaves. Executar o smoke com equipamento autorizado e volume baixo antes de habilitar o transporte. O mesmo nome de job é usado para que não existam dois ciclos concorrentes.

A recuperação imediata é desagendar apenas `aruka-smart-notifications` ou voltar o job para a operação somente SQL. Manter tabelas aditivas e histórico, voltar o bundle caso necessário e conferir a atualização do PWA. Se for necessária reversão de schema, preparar uma migration corretiva e ensaiar restauração em QA isolado antes de aplicar. A restauração de produção não foi ensaiada nesta fase.

Para a verificação física, testar Chrome desktop e PWA instalado em Android e iOS compatíveis. Confirmar permissão após clique, recebimento com aplicativo fechado, tela bloqueada genérica, abertura da central na janela correta, isolamento ao trocar de conta, sessão e tema preservados, atualização sem loop. Registrar sistema e versão do navegador, e separar evidência física de emulação.

O checkpoint `c1356dd` projeta parcelas com as regras de Financeiro e revalida pagamento e renovação antes da entrega. A stack isolada registrou 57 migrations e [os hashes da missão](migrations.sha256). Treino e avaliação aguardam decisão sobre [as fontes de agendamento propostas](monitoring-proposal.md). O check-in explícito do profissional usa a agenda escolhida para o aluno. O canal WhatsApp permanece adiado.

`733968a` mantém o evento vivo até a solicitação de ativação e teve ensaios bem-sucedidos. Repetições posteriores da [regressão local](pwa-upgrade.md) reproduziram a falha após a confirmação. O upgrade automático do PWA, a [aprovação visual](visual-refinement.md) e a decisão obrigatória de G5 seguem pendentes. G10 segue `PENDING`. Os demais resultados estão no [QA integrado](qa-vertical.md).

A Central pode ser ativada de forma independente após autorização e smoke de publicação. A [qualificação de Web Push](web-push-qualification.md) mantém a inscrição pelo provedor como `INCONCLUSIVE` e classifica envio pelo provedor, Edge hospedado e dispositivos físicos como `NOT_TESTED`. `PRODUCTION_ACTIVATION = NOT_AUTHORIZED` e `ADDITIONAL_RECURRING_COST = BRL_0`.
