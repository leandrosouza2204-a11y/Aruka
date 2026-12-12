# P0 — Upgrade do PWA

O teste instala o build exato do baseline 35cfe790 e alterna o servidor de QA para o candidato, preservando o perfil autenticado. O servidor local usa Cache-Control: no-store. Ambos os workers usam generateSW, o mesmo escopo e o fallback /index.html. O candidato acrescenta um script de push ao mesmo worker.

Antes da correção, o Chrome baixou e instalou o novo worker e armazenou o índice novo no precache Workbox. A confirmação retornou true e a página enviou SKIP_WAITING a um worker instalado. Após o prazo de observação, o registro ainda apresentava um worker em espera e a página continuava controlada pelo anterior. Não houve controllerchange. As revisões 1e5ac3faa4cf5cd30251c8e7b1d7491f e d6c1b83d1069f22e3c1e8aaab8bec878 coexistiam no precache e correspondiam, respectivamente, aos bundles index-6EFNfxmy.js e index-_4dZmbi1.js.

O script importado pelo candidato passou a usar event.waitUntil(self.skipWaiting()) ao receber SKIP_WAITING. Isso mantém o evento vivo até a solicitação de ativação. A decisão de atualizar continua no prompt existente. Com a alteração, o rastreamento registrou confirmação, mensagem e controllerchange. O HTML passou de index-QGAtAuZF.js para index-B_Dhi_fM.js, a página recarregou automaticamente e o teste da central, preferências e Push emulado passou. A sessão e o tema Dark foram mantidos. Não foi preciso limpar cache ou reinstalar o PWA.

O rastreamento de sucesso em pwa-upgrade-trace.json registra as revisões, os bundles e os hashes efetivamente servidos naquela execução sintética. A suíte usa VITE_SUPABASE_URL de loopback e chaves efêmeras, por isso hashes de novos ensaios podem diferir.

## Regressão em duas abas

O checkpoint da correção é `733968a`. O teste `node tests/smart-notifications/browser-smoke.mjs --pwa-upgrade` passou em 12/12/2026. Partiu de um perfil sintético limpo no baseline `35cfe790` e confirmou que as duas abas adquiriram o novo controlador após a confirmação. O rastreamento registrou uma recarga automática na aba principal, com a sessão e o tema Dark preservados e o bundle novo montado.

A segunda aba foi reaberta no mesmo perfil com a rede emulada offline. O Chrome serviu o HTML pelo service worker e apontou para o bundle novo. Com a rede restaurada, a central abriu pelo deep link e as preferências responderam. O Push emulado chegou ao mesmo worker. A abertura limpa do candidato passou no ensaio independente da primeira etapa, registrado em `qa-vertical.md`.
