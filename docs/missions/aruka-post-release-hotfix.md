# Hotfix pós-release do ARUKA

## Candidato financeiro

`FINANCIAL_RELEASE_CANDIDATE_STATUS = READY` no commit `6507cc7d152339eaa74590d2e4f42b9de600f3ff`. A autorização de release está pendente. O checkout desse commit passou por lint, build de produção, 101 testes, validação estática do Supabase e QA autenticado. Os resultados detalhados estão em `reports/post-release-hotfix/local-qualification.md`.

No baseline, a função legada recebia o valor integral do contrato e o gravava como pagamento 1/1 ao renovar com cobrança. A migration introduz uma função transacional que recebe separadamente valor do contrato, modalidade e valor recebido. O formulário começa sem recebimento e permite primeira parcela ou integral conforme o plano. Reenviar a mesma operação retorna o resultado original e não grava um segundo contrato ou pagamento. A última parcela usa o saldo para conciliar centavos.

O segundo defeito vinha da associação pelo dia do pagamento. O lançamento do contrato anterior no dia da renovação podia quitar o novo. Financeiro, Dashboard e Alunos passaram a usar o mesmo critério de associação baseado nos dados de pagamento e contrato. Pagamentos históricos com vínculo ambíguo permanecem no histórico e na receita recebida, sem liquidar automaticamente o ciclo atual.

Pela UI autenticada foram verificados contratação inicial e recebimento, renovação sem pagamento, integral e à vista, cancelamento, duplo clique, retry após resposta perdida, arredondamento, saldo residual e históricos. A fixture intermediária confirmou saldo e próxima parcela. Outra fixture confirmou que corrigir o histórico reduz a receita recebida e reabre saldo e vencimento sem alterar o valor contratual. Gestão Inteligente usa estimativas próprias, independentes do extrato.

| Frontend | Banco anterior | Banco atualizado |
| --- | --- | --- |
| Baseline | Reproduz o defeito | Recebimento parcelado bloqueado. À vista e sem recebimento funcionam |
| Candidato | `PGRST202`, mensagem ao operador e zero escritas | Fluxos financeiros qualificados localmente |

A cadeia descartável aplicou as 46 versões com Supabase CLI 2.109.1. Auth e PostgREST reais confirmaram o isolamento entre dois profissionais. Somente `authenticated` entre os papéis de cliente testados pode executar as funções. O cenário com banco anterior confirmou 45 versões e ausência da função v2. Storage sinalizou `unhealthy` nessa remontagem, sem impedir a verificação financeira. A causa do alerta não foi determinada.

Quando houver autorização, aplicar e verificar a migration primeiro. A proteção do endpoint legado cobre o período de transição. Só então integrar a revisão do frontend conforme o protocolo da PR #174. A evidência local inclui assets antigos sob Service Worker contra o banco atualizado e a troca de versão com sessão ativa.

## Auditoria e reparo histórico

A consulta read-only confirmou um caso de receita superestimada. As quantias e os parâmetros reais permanecem em `reports/post-release-hotfix/production-audit.local`, ignorado pelo Git. Um outro recebimento foi confirmado pelo operador como `LEGITIMATE` em contrato gratuito. Os lançamentos de contratação e renovação sem correspondência contratual permanecem inconclusivos. O impacto histórico adicional é desconhecido.

A consulta `historical-contract-association.sql` examinou 14 eventos de renovação no escopo autorizado. Dez ficaram fora da assinatura e quatro têm vínculo contratual inconclusivo. Nenhuma associação incorreta ou redução de valores a receber foi confirmada nesse escopo. Esse segundo defeito muda o saldo do contrato e não muda o dinheiro recebido. O teste sintético comprovou que a consulta encontra a assinatura quando os vínculos necessários existem.

O dry-run dirigido localizou o pagamento exato e conciliou os valores esperados. A reparação e a reversão após commit passaram em dados sintéticos, com auditoria, bloqueios, replay e rejeição de histórico alterado. A qualificação para produção depende de um login individual com privilégio mínimo verificado e de autorização específica. O modelo e a evidência estão em `reports/post-release-hotfix/repair-plan.md`.

## Autenticação e PWA

O login duplicado relatado não foi reproduzido nos testes locais. A investigação revisou as branches históricas de session guard e o fluxo atual de inicialização. As verificações usaram os builds de produção, credenciais inválidas, sessão nova e persistida, navegação, reload, saída, rota protegida após logout e refresh expirado simulado. A troca de Service Worker apresentou o aviso de atualização e preservou a sessão após a ação do operador. Na viewport de 390×844, uma submissão válida reabriu a área profissional. A ordem dos eventos de sessão, o carregamento do perfil e a versão instalada no dispositivo durante o incidente continuam sem evidência suficiente para explicar o relato. Nenhuma alteração de autenticação foi incorporada.

## Contato com alunos

A regra local de margem perdia precedência para as regras gerais `.app-main` e `.page-container`. O ajuste dá precedência ao seletor da página e reutiliza a largura da sidebar. O navegador verificou 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024, 390×844 e 320×568. Foram testados menus aberto e fechado, navegação até o Financeiro e de volta, reload, rolagem até os controles e validação de e-mail. As capturas locais estão em `reports/post-release-hotfix/screenshots/`. O candidato financeiro está fixado em um commit anterior a esse ajuste.

## Continuidade

A missão permanece `IN_PROGRESS`. Publicação, reparação histórica e verificações pós-release dependem de autorizações independentes. Custo recorrente adicional de R$ 0,00. O trabalho posterior de design system permanece em missão própria.
