# Hotfix pós-release — execução em andamento

## Financeiro

No baseline, a renovação envia o valor do contrato para a função legada, que grava o mesmo valor como pagamento 1/1. Uma fixture local em transação revertida confirmou contrato e pagamento de R$ 659,40 e saldo calculado zero, embora o cenário exigisse recebimento de R$ 109,90. Não identifica nem verifica o registro histórico do operador.

A implementação em preparação adiciona função transacional v2, chave de operação com bloqueio transacional, validação de modalidade e valor, formulário que inicia sem pagamento, e proteção do endpoint legado contra recebimento em planos parcelados. Clientes antigos podem continuar renovações sem pagamento ou de planos à vista; não podem registrar pagamento imediato em plano parcelado depois da migration. Cliente novo exige a migration previamente aplicada. A opção integral em plano parcelado é reconhecida como quitada pela soma recebida. A última parcela sugere o saldo para acomodar centavos. Não há suporte novo a pagamento parcial arbitrário.

Testes locais executados com rollback: primeira parcela, repetição sequencial da chave, chave reutilizada com dados diferentes, pagamento integral, ausência de pagamento, falha forçada e bloqueio de cliente legado. O teste de falha usa subtransação. Ainda faltam teste concorrente real, teste integrado pela interface, arredondamento em fluxo completo, casos de contratação inicial e validação dos consumidores. A migration foi aplicada diretamente apenas ao banco local para teste, sem registrar histórico de migration; não foi aplicada remotamente.

Consulta de candidatos read-only em `reports/post-release-hotfix/historical-renewal-candidates.sql`; configurações atuais do plano podem ter mudado e pagamentos integrais são legítimos. Nenhum registro remoto foi consultado ou alterado. IDs, reparo e rollback histórico dependem da identificação e da verificação do caso. Publicação e reparação remota exigem autorizações separadas e específicas.

## Autenticação e layout

Autenticação duplicada ainda não reproduzida nem corrigida. Ajuste pontual de especificidade CSS da página de contato preparado; falta QA visual responsivo. Não declarar incidentes resolvidos sem as validações previstas.

## Próxima missão

ARUKA — GLOBAL DARK PREMIUM DESIGN SYSTEM: expandir posteriormente tokens e componentes da identidade aprovada para a área profissional, preservando documentos para impressão. Fora deste hotfix.
