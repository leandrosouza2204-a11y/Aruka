# Prontidão local e futura publicação

A publicação depende de autorização explícita. O trabalho desta fase usa apenas o worktree da missão e a stack Docker sintética. Não houve alteração de plano nem contratação. Revalidar as cotas Free da organização antes de ativar. As evidências anteriores registram 6 de 500.000 invocações no período informado. Um ciclo de cinco minutos corresponde a 8.928 ciclos em 31 dias. Mesmo com uma invocação em cada ciclo, a estimativa seria 1,7856% da cota informada, antes do uso de outras funções. A central interna roda em SQL e o transporte só é acionado se houver entrega elegível.

| Frontend | Banco | Comportamento esperado |
| --- | --- | --- |
| Anterior | Anterior | Referência existente |
| Anterior | Novo | Módulos atuais seguem a cadeia publicada. Scheduler exige operação separada |
| Novo | Anterior | Central e preferências exibem erro recuperável. Os módulos existentes conservam suas rotas |
| Novo | Novo | Central, Agenda, contratos e check-ins disponíveis conforme a execução do scheduler |
| PWA instalado em versão anterior | Novo | Atualização pelo fluxo de confirmação existente. Ensaiar atualização entre os builds exatos antes da liberação |
| Novo | Novo, scheduler desabilitado | Consulta e alterações de estado disponíveis sobre o histórico já gerado |
| Novo | Novo, scheduler ativo | Lote recorrente de 100 por domínio. Web Push exige configuração e ativação específicas |

Na janela autorizada, conferir HEAD e cadeia remota, revalidar cotas e realizar backup proporcional de schema e dos dados afetados. Executar dry-run, PR e CI conforme o fluxo habitual. Aplicar primeiro as migrations, publicar o frontend e validar a central com o scheduler desativado. Ensaiar desligamento, sem substituir ou restaurar dados financeiros. Ativar o job SQL com `supabase/operations/smart_notifications_schedule.sql` depois do smoke.

Para Web Push, publicar a Edge Function somente após qualificação no runtime de destino. Configurar VAPID no servidor, com somente a chave pública no bundle, e as duas entradas de Vault previstas em `supabase/operations/smart_notifications_enable_push.sql`. Confirmar que os logs não contêm endpoints ou chaves. Executar o smoke com equipamento autorizado e volume baixo antes de habilitar o transporte. O mesmo nome de job é usado para que não existam dois ciclos concorrentes.

A recuperação imediata é desagendar apenas `aruka-smart-notifications` ou voltar o job para a operação somente SQL. Manter tabelas aditivas e histórico, voltar o bundle caso necessário e conferir a atualização do PWA. Se for necessária reversão de schema, preparar uma migration corretiva e ensaiar restauração em QA isolado antes de aplicar. A restauração de produção não foi ensaiada nesta fase.

Para a verificação física, testar Chrome desktop e PWA instalado em Android e iOS compatíveis. Confirmar permissão após clique, recebimento com aplicativo fechado, tela bloqueada genérica, abertura da central na janela correta, isolamento ao trocar de conta, sessão e tema preservados, atualização sem loop. Registrar sistema e versão do navegador, e separar evidência física de emulação.

O envio pelo provedor de push e o runtime hospedado permanecem sem teste. Parcelas e pagamentos exigem uma projeção do mesmo cálculo usado em Financeiro com revalidação no servidor. Treino e avaliação dependem de datas futuras confiáveis. O check-in explícito do profissional tem fonte própria e não infere execução ou adesão. O canal WhatsApp permanece adiado e nenhum fluxo foi criado para ele.

O ensaio local de atualização a partir de 35cfe790 reproduziu HTML antigo após a confirmação de atualização e deixou a página sem montar o aplicativo. A navegação direta com o bundle atual passou. O problema de atualização deve ser resolvido antes de aprovar o RC. A inscrição no provedor excedeu o prazo no perfil Chrome sintético, por isso Web Push real não foi qualificado.
