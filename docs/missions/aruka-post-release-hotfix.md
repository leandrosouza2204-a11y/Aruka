# Hotfix pós-release — execução em andamento

## Financeiro

No baseline, a renovação envia o valor do contrato para a função legada, que grava o mesmo valor como pagamento 1/1. Uma fixture local em transação revertida confirmou contrato e pagamento de R$ 659,40 e saldo calculado zero, embora o cenário exigisse recebimento de R$ 109,90. Não identifica nem verifica o registro histórico do operador.

A implementação em preparação adiciona função transacional v2, chave de operação com bloqueio transacional, validação de modalidade e valor, formulário que inicia sem pagamento, e proteção do endpoint legado contra recebimento em planos parcelados. Clientes antigos podem continuar renovações sem pagamento ou de planos à vista; não podem registrar pagamento imediato em plano parcelado depois da migration. Cliente novo exige a migration previamente aplicada. A opção integral em plano parcelado é reconhecida como quitada pela soma recebida. A última parcela sugere o saldo para acomodar centavos. Não há suporte novo a pagamento parcial arbitrário.

Testes locais executados com rollback: primeira parcela, repetição sequencial da chave, chave reutilizada com dados diferentes, pagamento integral, ausência de pagamento, falha forçada e bloqueio de cliente legado. O teste de falha usa subtransação. Ainda faltam casos de contratação inicial, estados intermediários e validação dos consumidores. A migration foi aplicada diretamente apenas ao banco local para teste, sem registrar histórico de migration; não foi aplicada remotamente.

Qualificação adicional: conexões concorrentes independentes passaram para mesma chave, conflito de parâmetros, chaves distintas no mesmo aluno e alunos distintos; retry após commit retornou o resultado original. Os registros sintéticos foram removidos. Um teste detectou quitação prematura de saldo residual quando todas as parcelas já tinham número registrado; a regra foi ajustada para manter saldo pendente. A validação de consumidores continua pendente. Detalhes em `reports/post-release-hotfix/local-qualification.md`.

Consulta de candidatos read-only em `reports/post-release-hotfix/historical-renewal-candidates.sql`; configurações atuais do plano podem ter mudado e pagamentos integrais são legítimos. O caso prioritário foi identificado por consulta somente leitura. O evento histórico não contém IDs de pagamento e contrato, exigindo correlação alternativa; a consulta genérica foi ajustada e testada localmente nesse cenário. A cobertura histórica permanece incompleta. Dados identificáveis e dry-run estão em arquivo local ignorado; nenhum registro remoto foi alterado. Publicação e reparação remota exigem autorizações separadas e específicas.

Auditoria read-only autorizada pelo operador e iniciada pela conexão dedicada autenticada e restrita ao projeto. Uma consulta confirmou `transaction_read_only=on` e ausência de privilégios de escrita em pagamentos. Um dry-run exclusivamente SELECT verificou o caso prioritário. Modelo genérico de reparo foi testado localmente com dados sintéticos e repetição idempotente; faltam revisão de privilégios, concorrência, ator de auditoria e recuperação antes de qualquer solicitação de execução específica. A auditoria e o reparo continuam incompletos.

Em QA autenticado local, uma renovação e as cinco parcelas subsequentes foram registradas pela UI na mesma fixture sintética. Outra fixture validou a distribuição de centavos em três parcelas; históricos finais foram comparados com o banco. Histórico, vencimentos e status visíveis em cada etapa ainda não foram integralmente verificados; cenários complementares permanecem pendentes.

Uma fixture sintética de saldo residual validou que a UI exibe e recebe o centavo pendente sem criar parcela contratual adicional; o modal passou a mostrar o saldo explicitamente. A migration também foi aplicada pelo CLI em banco local descartável com esquema parcial e permissões anteriores reproduzidas; o histórico oficial isolado e testes transacionais passaram. RLS completo e matriz de compatibilidade continuam pendentes.

## Autenticação e layout

Autenticação duplicada ainda não reproduzida nem corrigida. Ajuste pontual de especificidade CSS da página de contato preparado; falta QA visual responsivo. Não declarar incidentes resolvidos sem as validações previstas.

Em navegador local dedicado, uma submissão válida abriu a aplicação e a página de contato. Medições estabilizadas de 1920, 1440, 1366, 1024, 768, 390 e 320 px não indicaram título sobreposto ou overflow horizontal; imagens de 1440 e 390 foram inspecionadas. A captura mobile mostra o aviso de instalação PWA sobre parte do formulário; ainda falta testar interação, rolagem, outros módulos e estados de navegação. Esse login pontual não reproduz nem descarta o incidente ou a atualização da PWA.

## Próxima missão

ARUKA — GLOBAL DARK PREMIUM DESIGN SYSTEM: expandir posteriormente tokens e componentes da identidade aprovada para a área profissional, preservando documentos para impressão. Fora deste hotfix.
