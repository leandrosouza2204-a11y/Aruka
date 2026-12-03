# ARUKA — Global Light Premium

## Estado vigente — C03

C00, C01 e C02 concluídos localmente e aprovados visualmente; C02 no checkpoint `cea9758`. O operador autorizou C03: Alunos e Agenda profissional. Publicação, PR, push e C04 não estão autorizados. As limitações de C02 e o achado FUNC-DASH-001 permanecem no execution state.

## Histórico da missão (estados abaixo são históricos)
Missão incremental da área profissional. Dark Premium permanece padrão; Light Premium é escolhido manualmente. Baseline, decisões, gates e retomada estão no [execution state](../../ARUKA-GLOBAL-LIGHT-PREMIUM-EXECUTION-STATE.md).

C00: fundação visual e arquitetura de temas. C01: Dashboard profissional. C02: navegação global. C03: alunos e agenda. C04: treinos e exercícios. C05: avaliações e contato. C06: financeiro. C07: gestão inteligente e planos. C08: administração e logs. C09: autenticação e segurança. C10: homologação integrada.

Nesta fase somente C00 e C01 estão autorizados. A revisão visual do operador é obrigatória antes de C02. Sem publicação, PR, migração de banco ou infraestrutura nesta etapa.

## C00 e C01 — evidências e revisão

A base semântica está em `src/theme/lightPremium.css`; a aplicação é opt-in no Dashboard. O provedor e a migração versionada continuam inalterados. A comparação amostral de estilos Dark com a baseline, os testes de alternância e persistência, as larguras e as limitações estão registrados no execution state. As capturas reais e o índice lado a lado estão em `reports/global-light-premium/screenshots/c00-c01/`. A revisão visual do operador continua pendente e C02 não foi iniciado.

## Backlog controlado — C02 (não executar em C00/C01)

- Remover o azul legado do item ativo da barra inferior no Light Premium e uniformizar ícone, texto, borda e fundo com dourado.
- Corrigir a inconsistência entre ícone azul e texto dourado da sidebar.
- Avaliar a manutenção da sidebar e do cabeçalho institucional escuros no Light.
- Homologar o menu Mais nos dois temas.
- Avaliar contraste das barras de rolagem.

Esses pontos não bloqueiam a revisão dos ciclos C00/C01. C02 só começa após aprovação visual do operador.

## Finalização técnica de C00/C01

Os cenários adicionais de loading, erro, recuperação por recarga, tooltip nativo, fila, período, agenda e modal foram exercitados nos dois temas; a preferência foi confirmada após fechamento e reabertura do navegador com o mesmo perfil. Detalhes e limitações constam no estado vigente e em `results.json`. Os ciclos estão tecnicamente qualificados e aguardam homologação visual. O botão de repetição no cenário de falha controlada não recuperou a carga em nenhum dos temas; investigação funcional separada foi registrada sem alterar regras nesta missão.

## C02 — autorização e identidade híbrida

Operador aprovou C00 e C01 no checkpoint local 50b388d e autorizou C02. A direção Light mantém sidebar e cabeçalho escuros com marca branca, conteúdo claro, barra inferior e Mais claros e seleção dourada. C03, publicação, push e PR não estão autorizados. FUNC-DASH-001 permanece P2 / INVESTIGATION_PENDING, sem causa ou relação com o diff visual estabelecidas.

C02 implementa os estilos Light opt-in do shell híbrido em `src/theme/navigationLightPremium.css`, preservando a navegação e o Dark. As evidências e limitações constam no execution state e no índice `reports/global-light-premium/screenshots/c02/index.html`. A aprovação visual de C02 e a autorização para C03 permanecem pendentes.

C03 está em implementação: as folhas de Alunos e Agenda foram adicionadas com escopo Light e QA parcial local; os gates e evidências pendentes estão no execution state. C04 e publicação permanecem não autorizados.

Retomada C03: refinamentos de densidade, legibilidade e estados vazios foram aplicados ao Light. O QA e suas limitações estão no execution state e no índice C03. C03 permanece em andamento; C04 e publicação seguem não autorizados.

## Qualificação técnica C03

C03 foi qualificado tecnicamente para revisão visual do operador, com teste de gravação sintética não executado por não se comprovar integralmente o isolamento do backend. Detalhes, cobertura e limitações estão no estado vigente; publicação e C04 permanecem não autorizados.
