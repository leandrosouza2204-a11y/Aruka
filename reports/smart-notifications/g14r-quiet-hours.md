# G14.R — seletor de horário de silêncio

## Diagnóstico

O operador relatou o botão Definir parcialmente cortado à direita no PWA Android para Início e Fim, ao selecionar 22:00 e 08:00. Foram confirmados dois `input type="time"` em `NotificationPreferences`. O Aruka não renderizava um diálogo ou botão Definir para esses campos. O botão fazia parte da interface entregue pelo Chrome Android. A causa interna do corte no navegador e a falha histórica do upgrade automático do PWA continuam sem diagnóstico conclusivo. A emulação Chrome verificou o modal do Aruka. O seletor nativo do Android requer confirmação física. [Controle nativo de horário no Chrome Android](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/input/time)

## Correção e QA

Início e Fim abrem um único editor dentro do modal de preferências. Os campos numéricos aceitam qualquer minuto entre 00:00 e 23:59, com edição direta, passo unitário pelas setas e feedback de faixa. Escape e Cancelar descartam o rascunho e devolvem o foco. Definir atualiza somente o horário exibido nas preferências. Salvar preferências continua responsável pela persistência. O formato do banco, São Paulo, o intervalo atravessando a meia-noite e o check-in às 9h foram preservados.

O editor usa os tokens do modal e o fluxo de layout, sem outro diálogo. A área de preferências acompanha a diferença entre viewport visual e de layout quando há redução de altura e escala normal. O viewport global e o zoom permanecem disponíveis. [Viewport e teclado virtual no Chrome Android](https://developer.chrome.com/blog/viewport-resize-behavior)

- QA isolado com Auth e PostgREST sintéticos. Build Vite, ESLint dirigido, 12 testes Node e `git diff --check` aprovados.
- 24 medições de Início e Fim em Light e Dark nas larguras de 320, 360, 390, 412, 768 e 1366 px. Duas medições adicionais usaram altura de 300 px e viewport visual de teclado simulado. O editor e seus controles permaneceram dentro da área visível. Os controles medidos têm pelo menos 44 × 44 CSS px.
- Verificados valores 22:00 e 08:00, limites 00:00 e 23:59, bloqueio de 24:00, ajuste por seta, Escape, retorno de foco, Cancelar, Definir sem gravação, persistência de 22:07–08:00 após recarga, Central e check-in.
- 12 capturas novas dos dois campos nos tamanhos de 320, 390 e 1366 px, em ambos os temas. O ensaio é evidência de emulação. A validação física do hotfix no Android segue pendente. [Dimensões e hashes das capturas](screenshots/g14r/inventory.json)

## Publicação controlada

Candidato funcional `9c2141a00abad8210736d78e32d2fd6e633bff86` na branch `fix/smart-notifications-time-picker`, baseada no merge `45ce0473727d4ecf789a936d57d5cc84b59e2008` e no deployment recuperável `dpl_i31JFnRT5BWrJMinpYtSofm9bVhG`. A referência anterior à missão permanece `35cfe790`, deployment `dpl_uxa2uhYBijpQ9PknxLyjE2TFa3xF`. O Preview automático fica desativado somente para a branch corretiva, pois compartilha a configuração Supabase de produção. O CI obrigatório e o deploy da `main` seguem aplicáveis. [Configuração Git da Vercel](https://vercel.com/docs/project-configuration/git-configuration#gitdeploymentenabled)

O schema de produção permanece com 58 migrations e zero jobs da missão. O hotfix não altera SQL, RLS, grants, scheduler ou transporte. A geração recorrente e o Web Push aguardam a aprovação física do seletor. Custo recorrente adicional de R$ 0,00.

Em 13/12/2026 às 19h44, horário de São Paulo, o GitHub integrou o candidato documental `e93efb4bbcfaac98d70d203e6b9c10f728932931` como `e23d0cd239cca9beb2ac2ad50b79cd3dcecce539` na `main`. O check obrigatório `validation` passou no PR. Os paths deste hotfix não disparam o workflow em pushes à `main`, então o workflow existente foi acionado manualmente para o SHA do merge. [PR #191](https://github.com/leandrosouza2204-a11y/Aruka/pull/191) · [CI do PR](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49150088467) · [CI da main](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49174315204)

O CI pós-merge passou na `main` em `e23d0cd`, incluindo os gates 1 a 9 e a limpeza do ambiente isolado. A árvore do merge coincide com a do candidato aprovado. [Validação da main](https://github.com/leandrosouza2204-a11y/Aruka/actions/runs/49174315204/job/151272175271)

A Vercel apontou o domínio oficial para o deployment `dpl_8uVprh2YRatz4eR96nzkrbBXbUrZ`, em `READY` e no SHA do merge. O domínio respondeu com HTTP 200 no HTML, no bundle `/assets/index-D5bGPSyq.js`, no manifesto e no service worker. [Domínio oficial](https://www.aruka.com.br/)

O smoke autenticado passou com uma conta sintética e viewport móvel de 390 px no Chrome. Início em Light e Fim em Dark exibiram os controles completos, com pelo menos 44 × 44 CSS px. Cancelar preservou 22:00. Definir mostrou 09:00 no rascunho com 08:00 ainda no banco. Salvar preferências persistiu 09:00 após recarga, com sessão e check-in disponíveis. A conta sintética foi removida. A conferência posterior no Supabase encontrou 58 migrations, duas colunas de horário no formato original, zero jobs, zero entradas da missão no Vault e zero contas sintéticas do hotfix.

G14.R aguarda o teste físico do PWA Android nos dois campos em Light e Dark, com os botões visíveis, cancelamento, confirmação, salvamento, persistência e sessão preservada. Os resultados históricos locais do upgrade do PWA permanecem registrados no [estado de execução](../../ARUKA-SMART-NOTIFICATIONS-EXECUTION-STATE.md).

Em 14/12/2026, o operador confirmou a correção visual nas gravações do Android e do Chrome Desktop e o cancelamento sem alteração. A aceitação final segue pendente de persistência e sessão físicas. A padronização com a Agenda foi solicitada pelo operador e registrada em [G14.R.1](g14r1-quiet-hours.md).
