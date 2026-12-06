# Qualificação residual autenticada — R0 a R5

Baseline publicada: PR #182, merge `118c87d62fb1ee95f11e9855080f03a80ceb7805`; branch de trabalho `fix/global-premium-final-residual`, HEAD `d569a3340132abc4d8c656d7dced392fcf5cb54e`, ancestral da main publicada. O operador relatou navegação desktop e Android físico, tema, sessão, menu Mais e preparação de compartilhamento da agenda; nenhum teste adicional é inferido.

## PWA-01

O botão existente chamava `updateServiceWorker(true)` sem aguardar resultado, feedback, bloqueio de cliques ou tratamento de falha. O registro Workbox envia `SKIP_WAITING` e recarrega ao receber `controlling`; a causa exata do clique relatado em produção não foi comprovada. A correção local apresenta confirmação sobre alterações não salvas, estado de processamento, prevenção de cliques repetidos e erro com nova tentativa; o aviso é ocultado durante diálogo operacional. Se outra aba ativar a versão, o recarregamento desta aba passa a depender da confirmação do usuário.

O teste sintético local usa builds A e B na mesma origem, com autenticação QA local, e uma segunda atualização do worker B para C. Foram verificados o código B, novo carregamento, cancelamento da confirmação, sessão e tema, fechamento e reabertura da aba e ausência de aviso indevido. O teste passou; uma execução anterior da verificação mais estrita expirou na segunda atualização antes de três execuções posteriores passarem. Não se considera isso prova de estabilidade física no Android ou de resolução da causa específica do relato. `pwa-upgrade-results.json` guarda a execução final; instalação física permanece pendente.

## PWA-02

O manifesto público retorna HTTP 200, `Cache-Control: public, max-age=0, must-revalidate`, nome Aruka, `start_url` e `scope` iguais a `/`, e não declara `id` explícito. Os quatro ícones padrão/maskable retornam HTTP 200 e `image/png`, dimensões declaradas corretas, ETag e bytes iguais aos assets locais aprovados. O manifesto, cache do service worker e metadados da instalação são mecanismos distintos; a razão de o Android ainda mostrar o ícone antigo não foi identificada. A persistência de metadados do navegador/sistema é uma possibilidade, não causa comprovada. Não foram alterados identidade, URLs ou recursos PWA; não se promete atualização instantânea. Evidência: `../p7r11-public-smoke/pwa-manifest-production.json`.

## TABLE-01

Coluna fixa preservada. Administração Light/Dark foi verificada nas larguras 1920, 1440, 1366, 1280 e 1024 quanto a acesso às ações, overflow no documento e barra de scroll quando aplicável. Financeiro Dark e Light foram verificados nessas larguras, nos três pontos de scroll, com fundo opaco e abertura/fechamento do menu. No Financeiro Light, o teste detectou ações fora da área visível em 1440 px: o `overflow: hidden` inline da tabela interferia no sticky. A regra localizada de `overflow: visible` para a tabela corrigiu o teste, preservando a rolagem do contêiner; no Light também foi conferida a sidebar recolhida. A inspeção dirigida não demonstra todos os textos, combinações de sidebar ou dispositivos; JSONs de matriz registram métricas sintéticas.

## UX-01

No Financeiro, os cartões recebiam valores zerados antes de a consulta concluir e após erro, pois o resumo era calculado a partir de arrays vazios. A alteração separa erro de carregamento de erros de ações e apresenta `…` durante carga e `Indisponível` na falha; sucesso vazio continua exibindo zero. As fórmulas e consultas não foram alteradas. No Dashboard, os indicadores principais já possuem estados de carga e erro; a ocorrência observada não foi reproduzida como erro nessa tela.

## Controles e limites

Testes de estado financeiro e utilitários PWA passaram; lint, build e diff-check passaram no código preparado. A prova PWA usa navegador automatizado e dados locais; não prova comportamento de Android físico, instalação real, persistência de formulários de todos os módulos ou estabilidade em múltiplas abas. A validação física do operador é posterior a eventual publicação. A landing e os dez assets comerciais não foram alterados. Não houve alteração de banco, RLS, infraestrutura, regra financeira ou dado de produção. Custo adicional recorrente: R$ 0,00.

Os diretórios locais `.dashboard-qa-pwa-a`, `.dashboard-qa-pwa-b` e `.dashboard-qa-pwa-residual-build` são builds de teste regeneráveis; perfis Chrome e outros artefatos locais permanecem preservados até o cleanup autorizado. Nenhuma nova publicação está autorizada; o checkpoint complementar e a decisão de publicação ainda são necessários.
