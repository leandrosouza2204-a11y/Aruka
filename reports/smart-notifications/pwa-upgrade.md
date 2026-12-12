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

Classificação atual do upgrade automático em duas abas: `FAIL` intermitente. A evidência de sucesso anterior, que inclui navegação offline pelo precache, foi preservada em [pwa-upgrade-trace.json](pwa-upgrade-trace.json).
