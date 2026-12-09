# Supabase Operations

Este diretorio contem SQL operacional dependente de ambiente. Arquivos aqui nao fazem parte da cadeia automatica de migrations e nao devem ser aplicados por `supabase db push`.

## Arquivos

- `20260712090000_agendar_encerramentos_automaticos_dry_run.sql`: agenda job com `pg_cron`, `pg_net`, Vault secret e chamada de Edge Function. Deve ser executado somente por runbook aprovado no ambiente correto.

## Regras

- Confirmar ambiente antes de qualquer execucao.
- Nunca executar automaticamente em ambiente novo.
- Nunca versionar secrets.
- Validar URL, secret Vault e janela operacional antes de aplicar.


- `smart_notifications_schedule.sql` configura apenas o ciclo SQL de notificações.
- `smart_notifications_enable_push.sql` usa o mesmo job e acrescenta a chamada do worker somente quando há entrega elegível. Requer autorização de ativação, credenciais do transporte e entradas Vault nomeadas no próprio arquivo.
- Para parar apenas Smart Notifications, executar `select cron.unschedule('aruka-smart-notifications');` no banco autorizado.
