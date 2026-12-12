# P0 — Upgrade do PWA

O teste instala o build exato do baseline 35cfe790 e alterna o servidor de QA para o candidato, preservando o perfil autenticado. O servidor local usa Cache-Control: no-store. Ambos os workers usam generateSW, o mesmo escopo e o fallback /index.html. O candidato acrescenta um script de push ao mesmo worker.

Antes da correção, o Chrome baixou e instalou o novo worker e armazenou o índice novo no precache Workbox. A confirmação retornou true e a página enviou SKIP_WAITING a um worker instalado. Após o prazo de observação, o registro ainda apresentava um worker em espera e a página continuava controlada pelo anterior. Não houve controllerchange. As revisões 1e5ac3faa4cf5cd30251c8e7b1d7491f e d6c1b83d1069f22e3c1e8aaab8bec878 coexistiam no precache e correspondiam, respectivamente, aos bundles index-6EFNfxmy.js e index-_4dZmbi1.js.

O script importado pelo candidato passou a usar event.waitUntil(self.skipWaiting()) ao receber SKIP_WAITING. Isso mantém o evento vivo até a solicitação de ativação. A decisão de atualizar continua no prompt existente. Com a alteração, o rastreamento registrou confirmação, mensagem e controllerchange. O HTML passou de index-QGAtAuZF.js para index-B_Dhi_fM.js, a página recarregou automaticamente e o teste da central, preferências e Push emulado passou. A sessão e o tema Dark foram mantidos. Não foi preciso limpar cache ou reinstalar o PWA.

O rastreamento de sucesso em pwa-upgrade-trace.json registra as revisões, os bundles e os hashes efetivamente servidos naquela execução sintética. A suíte usa VITE_SUPABASE_URL de loopback e chaves efêmeras, por isso hashes de novos ensaios podem diferir.

## Regressão em duas abas

O checkpoint da correção é `733968a`. O teste `node tests/smart-notifications/browser-smoke.mjs --pwa-upgrade` passou em 12/12/2026. Partiu de um perfil sintético limpo no baseline `35cfe790` e confirmou que as duas abas adquiriram o novo controlador após a confirmação. O rastreamento registrou uma recarga automática na aba principal, com a sessão e o tema Dark preservados e o bundle novo montado.

A abertura limpa do candidato passou em um ensaio separado, registrado em `qa-vertical.md`.

## Falha intermitente após a confirmação

Uma repetição posterior encontrou novamente o candidato no precache e o worker instalado, ainda em espera após `SKIP_WAITING`. O [rastreamento da recorrência](pwa-upgrade-intermittent-trace.json) confirma que a página permaneceu no bundle antigo. A hipótese de carregamento assíncrono foi verificada com `inlineWorkboxRuntime`, que realizou a importação síncrona dos listeners e [reproduziu a falha](pwa-upgrade-inline-trace.json). A configuração original foi mantida. [Opções de geração do Workbox](https://developer.chrome.com/docs/workbox/modules/workbox-build)

O modo `--trace-worker`, limitado ao servidor sintético, confirmou que o candidato recebeu a mensagem. A promessa de `skipWaiting()` continuou pendente durante a janela de observação, com o controlador antigo ativo. O Chromium pode adiar a troca até o controlador anterior ficar ocioso. A condição específica de espera no Chrome ensaiado permanece em investigação. [Código de ativação do Chromium](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/content/browser/service_worker/service_worker_registration.cc)

Após a falha, o ensaio fechou as duas abas antigas, abriu uma nova no mesmo perfil e recuperou a Central pelo deep link, com sessão e tema preservados. O teste confirmou um único login, sem limpar cache ou reinstalar. A reabertura online passou nesse cenário de recuperação. [Rastreamento do diagnóstico](pwa-upgrade-worker-diagnostic.json)

Classificação no checkpoint anterior: `FAIL` intermitente. A evidência de sucesso daquela fase, que inclui navegação offline pelo precache, foi preservada em [pwa-upgrade-trace.json](pwa-upgrade-trace.json).

## Qualificação do candidato atual

O ensaio dirigido trocou o comando de atualização do DevTools por `ServiceWorkerRegistration.update()`. O primeiro teste com duas abas passou, incluindo fechamento e reabertura reais no mesmo perfil. Os três perfis independentes do candidato também passaram, cada um com uma aba visível, uma em segundo plano, troca de controlador, uma recarga na aba que confirmou e navegação offline pelo precache. O ensaio de uma aba ainda reproduziu a espera após a confirmação. A hipótese de que o comando do DevTools era a única causa ficou descartada. [API de atualização do navegador](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/update)

| Critério | Resultado local | Evidência |
| --- | --- | --- |
| `PWA_MULTI_CLIENT_UPGRADE` | FAIL intermitente no build final | [PASS 1](pwa-upgrade-final-multi-1.json) · [FAIL 2](pwa-upgrade-final-multi-2.json) · [FAIL 3](pwa-upgrade-final-multi-3.json) |
| `PWA_SINGLE_CLIENT_UPGRADE` | FAIL em Chrome headless e gráfico | [Headless](pwa-upgrade-rc-single.json) · [Gráfico](pwa-upgrade-rc-single-headed.json) |
| `PWA_SESSION_PRESERVATION` | PASS nos fluxos que ativaram o candidato | Os ensaios em duas abas usaram um login por perfil |
| `PWA_THEME_PRESERVATION` | PASS nos fluxos que ativaram o candidato | Dark preservado na recarga e na nova aba |
| `PWA_DEEP_LINK` | PASS após ativação | Nova aba abriu a Central com o deep link |
| `PWA_OFFLINE_REGRESSION` | PASS nos ensaios que ativaram o candidato | Nova aba obteve o HTML do precache e referenciou o bundle candidato |
| `PWA_RECOVERY_ASSISTED` | PASS no candidato | [Rastreamento](pwa-upgrade-rc-assisted.json) · [Captura mobile](screenshots/qualification/pwa-recovery-dark-390.png) |

A coordenação usa a troca de controlador do próprio registro, com recarga automática somente na aba que confirmou e somente enquanto a solicitação está ativa. As outras abas solicitam confirmação antes da recarga. Um `BroadcastChannel` poderia compartilhar texto de status, mas não resolver a espera do registro. Se o pedido permanecer pendente após 15 segundos, o candidato orienta salvar alterações, fechar as abas ou janelas do Aruka e reabrir o aplicativo. O build de produção anterior pode apresentar apenas sua própria mensagem até carregar o candidato.

A segunda tentativa dirigida usou Chrome gráfico para verificar se a falha se limitava ao modo headless. Com uma única aba, o candidato também ficou instalado e em espera após `SKIP_WAITING`, com o bundle anterior e sem `controllerchange`. A recuperação foi exercitada entre dois builds do candidato com uma espera induzida. A orientação apareceu no prazo, e fechar as duas abas e reabrir no mesmo perfil preservou sessão, tema e deep link.

O build com o acabamento visual final foi ensaiado novamente em três perfis independentes, com uma aba visível e uma em segundo plano. O primeiro passou. Nos ensaios 2 e 3 o novo worker permaneceu instalado em espera e a aba principal manteve o bundle anterior. Os [três PASS do conjunto anterior](pwa-upgrade-rc-multi-1.json), [segundo ensaio](pwa-upgrade-rc-multi-2.json) e [terceiro ensaio](pwa-upgrade-rc-multi-3.json) ficam preservados como evidência histórica de intermitência. A decisão de risco abrange uma e duas abas.

## Aceitação condicionada e recuperação no G9

| Estado | Resultado |
| --- | --- |
| `PWA_SINGLE_CLIENT_UPGRADE` | `FAIL` |
| `PWA_MULTI_CLIENT_UPGRADE` | `FAIL_INTERMITTENT` |
| `PWA_RECOVERY_ASSISTED` | `PASS_LOCAL` |
| `PWA_ROOT_CAUSE` | `UNRESOLVED` |

O operador aceitou o risco residual do upgrade automático em uma e duas abas, condicionado ao QA final e à recuperação local. Os ensaios a seguir induziram o estado de espera após a confirmação para medir a recuperação isoladamente. Os três hashes do build candidato foram idênticos nas duas transições e nas capturas. [Identificação do build](g9-evidence.md)

| Transição | Resultado dirigido |
| --- | --- |
| A. `35cfe790` → candidato final | PASS. A nova orientação ainda não aparece no baseline. Foram fechadas as duas abas do Aruka e o deep link abriu o candidato em uma nova aba no mesmo perfil. [Rastreamento A](pwa-upgrade-g9-baseline-recovery.json) |
| B. Build com recuperação assistida → build seguinte no QA | PASS. A orientação para salvar alterações e reabrir apareceu depois da espera. Fechar as duas abas e reabrir recuperou o mesmo build final usado em A. A troca de build de origem foi simulada com configuração sintética em QA. [Rastreamento B](pwa-upgrade-g9-assisted-recovery.json) |

Em A e B, o controlador ativo serviu o documento, o bundle candidato montou a Central e a rota de notificação, a sessão e o tema Dark foram preservados. Cada reabertura registrou um documento e o perfil fez um único login no ensaio. A recuperação utilizou o perfil e seu precache existentes. A produção exige ensaio físico do primeiro upgrade e da recuperação antes de ligar o scheduler. Na primeira transição, a orientação de salvar o trabalho aberto e fechar todas as abas ou janelas deve ser comunicada na janela de publicação.
