# Prontidão local e futura publicação

| Critério | Estado |
| --- | --- |
| `RC_LOCAL_QUALIFICATION` | `RISK_DECISION_REQUIRED` para o upgrade automático do PWA |
| `RELEASE_AUTHORIZATION` | `NOT_AUTHORIZED` |
| `REMOTE_QUALIFICATION` | `NOT_TESTED` |
| `PHYSICAL_VALIDATION` | `NOT_TESTED` |

Revalidar na janela autorizada as cotas Free da organização. As evidências anteriores registram 6 de 500.000 invocações no período informado. Um ciclo de cinco minutos corresponde a 8.928 ciclos em 31 dias. Uma invocação em cada ciclo representaria 1,79% da cota observada, antes do uso de outras funções. A central interna roda em SQL e o transporte só é acionado se houver entrega elegível.

| Frontend | Banco | Comportamento esperado |
| --- | --- | --- |
| Anterior | Anterior | Referência existente |
| Anterior | Novo | Módulos atuais seguem a cadeia publicada. Scheduler exige operação separada |
| Novo | Anterior | Central e preferências exibem erro recuperável. Os módulos existentes conservam suas rotas |
| Novo | Novo | Central, Agenda, contratos, parcelas, check-ins e lembretes pontuais disponíveis conforme a execução do scheduler |
| PWA instalado em versão anterior | Novo | A espera após confirmação foi reproduzida em uma aba, no Chrome headless e gráfico, e voltou a ocorrer em duas abas no build final. A recuperação após fechar e reabrir no mesmo perfil passou |
| Novo | Novo, scheduler desabilitado | Consulta e alterações de estado disponíveis sobre o histórico já gerado |
| Novo | Novo, scheduler ativo | Lote recorrente de 100 por domínio. Web Push exige configuração e ativação específicas |

Na janela autorizada, conferir HEAD, `main`, cadeia remota, compatibilidade de frontend e banco e limites do plano Free. Realizar backup proporcional de schema e dados afetados, registrar a recuperação prevista e executar dry-run das migrations. Depois de PR, CI e merge aprovados, aplicar migrations, publicar frontend e validar a abertura da Central, permissões, preferências e atualização do PWA com o scheduler desativado. Ativar apenas o job SQL com `supabase/operations/smart_notifications_schedule.sql` depois do smoke.

Para Web Push, publicar a Edge Function somente após qualificação no runtime de destino. Configurar VAPID no servidor, com somente a chave pública no bundle, e as duas entradas de Vault previstas em `supabase/operations/smart_notifications_enable_push.sql`. Confirmar que os logs não contêm endpoints ou chaves. Executar o smoke com equipamento autorizado e volume baixo antes de habilitar o transporte. O mesmo nome de job é usado para que não existam dois ciclos concorrentes.

A recuperação imediata é desagendar apenas `aruka-smart-notifications` ou voltar o job para a operação somente SQL. Manter tabelas aditivas e histórico, voltar o bundle caso necessário e conferir a atualização do PWA. Se for necessária reversão de schema, preparar uma migration corretiva e ensaiar restauração em QA isolado antes de aplicar. A restauração de produção não foi ensaiada nesta fase.

Para a verificação física, testar Chrome desktop e PWA instalado em Android e iOS compatíveis. Confirmar permissão após clique, recebimento com aplicativo fechado, tela bloqueada genérica, abertura da central na janela correta, isolamento ao trocar de conta, sessão e tema preservados, atualização sem loop. Registrar sistema e versão do navegador, e separar evidência física de emulação.

O checkpoint `c1356dd` projeta parcelas com as regras de Financeiro e revalida pagamento e renovação antes da entrega. A stack isolada registrou 58 migrations e [os hashes da missão](migrations.sha256). O conceito visual e o contrato de acompanhamento foram aprovados. A nova fonte de treino e avaliação passou em Auth/PostgREST, no ciclo SQL e na interface compartilhada. [Contrato de acompanhamento](monitoring-proposal.md)

`733968a` mantém o evento vivo até a solicitação de ativação. O upgrade automático apresentou falha em uma e duas abas. O G10 depende da decisão explícita sobre esse risco. A versão de produção `35cfe790` ainda usa a mensagem anterior. O plano de operação deve incluir a recuperação pelo fechamento das abas antes de qualquer publicação autorizada. [Qualificação do PWA](pwa-upgrade.md)

A Central pode ser ativada de forma independente após autorização e smoke de publicação. A inscrição efêmera no Chrome gráfico local foi confirmada e revogada. Envio pelo provedor, Edge hospedado e dispositivos físicos continuam `NOT_TESTED`. Qualificar primeiro o transporte em ambiente aprovado, testar entrega sintética em desktop e Android e comparar a atualização do PWA instalado à linha de produção. Ao encerrar, revogar inscrições e segredos temporários, desagendar jobs de QA, guardar evidências e conferir `main` limpa e sincronizada. [Qualificação de Web Push](web-push-qualification.md)

`PRODUCTION_ACTIVATION = NOT_AUTHORIZED`, `WHATSAPP_INTEGRATION = DEFERRED` e `ADDITIONAL_RECURRING_COST = BRL_0`. [Contrato de extensão futura](whatsapp-adapter-contract.md)
