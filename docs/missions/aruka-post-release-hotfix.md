# Hotfix pós-release — execução em andamento

## Financeiro

No baseline, a renovação envia o valor do contrato para a função legada, que grava o mesmo valor como pagamento 1/1. Uma fixture local em transação revertida confirmou contrato e pagamento de R$ 659,40 e saldo calculado zero, embora o cenário exigisse recebimento de R$ 109,90. Não identifica nem verifica o registro histórico do operador.

A implementação em preparação adiciona função transacional v2, chave de operação com bloqueio transacional, validação de modalidade e valor, formulário que inicia sem pagamento, e proteção do endpoint legado contra recebimento em planos parcelados. Clientes antigos podem continuar renovações sem pagamento ou de planos à vista; não podem registrar pagamento imediato em plano parcelado depois da migration. Cliente novo exige a migration previamente aplicada. A opção integral em plano parcelado é reconhecida como quitada pela soma recebida. A última parcela sugere o saldo para acomodar centavos. Não há suporte novo a pagamento parcial arbitrário.

Testes locais executados com rollback: primeira parcela, repetição sequencial da chave, chave reutilizada com dados diferentes, pagamento integral, ausência de pagamento, falha forçada e bloqueio de cliente legado. O teste de falha usa subtransação. Ainda faltam teste integrado pela interface, arredondamento em fluxo completo, casos de contratação inicial e validação dos consumidores. A migration foi aplicada diretamente apenas ao banco local para teste, sem registrar histórico de migration; não foi aplicada remotamente.

Qualificação adicional: conexões concorrentes independentes passaram para mesma chave, conflito de parâmetros, chaves distintas no mesmo aluno e alunos distintos; retry após commit retornou o resultado original. Os registros sintéticos foram removidos. A soma das seis parcelas foi verificada no banco e o próximo vencimento em teste de domínio; as parcelas posteriores foram inseridas diretamente no teste, não pela interface. Um teste detectou quitação prematura de saldo residual quando todas as parcelas já tinham número registrado; a regra foi ajustada para manter saldo pendente. A validação integrada, o arredondamento completo 100/3 e os consumidores continuam pendentes. Detalhes em `reports/post-release-hotfix/local-qualification.md`.

Consulta de candidatos read-only em `reports/post-release-hotfix/historical-renewal-candidates.sql`; configurações atuais do plano podem ter mudado e pagamentos integrais são legítimos. Nenhum registro remoto foi consultado ou alterado. IDs, reparo e rollback histórico dependem da identificação e da verificação do caso. Publicação e reparação remota exigem autorizações separadas e específicas.

Auditoria read-only autorizada pelo operador. O projeto ativo foi identificado, mas a conexão MCP disponível também expõe funções de escrita e projetos múltiplos; não foi possível confirmar `read_only=true` e escopo de projeto. Portanto, nenhuma consulta SQL financeira foi executada remotamente. Conforme a [documentação do MCP Supabase](https://supabase.com/docs/guides/ai-tools/mcp), esses controles são configurados por parâmetros de conexão. A auditoria permanece pendente até uma conexão restrita verificável estar disponível.

Em QA autenticado local, uma renovação e as cinco parcelas subsequentes foram registradas pela UI na mesma fixture sintética. As somas persistidas alcançaram R$ 659,40 e a interface apresentou quitação sem sétima cobrança. Histórico, vencimentos e status visíveis em cada etapa ainda não foram integralmente verificados; arredondamento e cenários complementares permanecem pendentes.

## Autenticação e layout

Autenticação duplicada ainda não reproduzida nem corrigida. Ajuste pontual de especificidade CSS da página de contato preparado; falta QA visual responsivo. Não declarar incidentes resolvidos sem as validações previstas.

Em navegador local dedicado, uma submissão válida abriu a aplicação e a página de contato. Medições estabilizadas de 1920, 1440, 1366, 1024, 768, 390 e 320 px não indicaram título sobreposto ou overflow horizontal; imagens de 1440 e 390 foram inspecionadas. A captura mobile mostra o aviso de instalação PWA sobre parte do formulário; ainda falta testar interação, rolagem, outros módulos e estados de navegação. Esse login pontual não reproduz nem descarta o incidente ou a atualização da PWA.

## Próxima missão

ARUKA — GLOBAL DARK PREMIUM DESIGN SYSTEM: expandir posteriormente tokens e componentes da identidade aprovada para a área profissional, preservando documentos para impressão. Fora deste hotfix.
