# Refinamento residual da tabela de Administração

Baseline publicada: PR #183, merge `678024f91ea58006c614e81aadd8a3dae4dd88dd`. A captura do operador não foi incluída nas evidências. A largura exata dessa captura não foi informada; a reprodução dirigida usa 1366 px com sidebar expandida e dados sintéticos.

## Diagnóstico

Em 1366 px no tema Dark, o contêiner disponível tinha 1.011 px, enquanto a tabela tinha largura mínima de 1.200 px: excesso de 189 px. As larguras de Assinatura e Atenção eram 168 e 192 px, respectivamente. A coluna fixa de Ações encobria parte dos cabeçalhos enquanto havia overflow. As regras específicas de Light e Dark fixavam o mínimo em 1.200 px e distribuíam 14% e 16% para essas duas colunas. A barra superior refletia o overflow real.

O ajuste mantém o sticky, as colunas e o tamanho das fontes; estabelece largura mínima de 1.000 px e redistribui as oito colunas. Em 1366 px o contêiner e a tabela medem 1.011 px, com excesso zero; Assinatura e Atenção passam a 111 e 142 px. Cabeçalhos e datas completas foram conferidos sem sobreposição por Ações.

## Resultado dirigido

| Viewport | Contêiner / tabela | Excesso | Resultado |
| --- | --- | --- | --- |
| 1920 | Dark 1580/1580; Light 1200/1200 | 0 px | Sem barra |
| 1440 | 1100/1100 | 0 px | Sem barra |
| 1366 | 1011/1011 | 0 px | Sem barra; Vencimento e Ações visíveis |
| 1280 | 925/1000 | 75 px | Scroll localizado; conteúdo e ações acessíveis |
| 1024 | 949/949 | 0 px | Layout responsivo; sem barra |

Os resultados são iguais em ambos os temas, salvo a largura de 1920 indicada. A sidebar recolhida foi testada em 1366 em ambos os temas; menus foram abertos e fechados sem acionar operações. A visualização mobile de cartões não apresentou overflow do documento. As datas sintéticas completas foram medidas em cada cenário. A matriz não prova legibilidade de todos os nomes, e-mails ou estados possíveis; conteúdos reais extensos podem quebrar linha.

Evidências sintéticas: `before-metrics.json`, `after-matrix.json`, `admin-before-1366.png`, `admin-after-dark-1366.png` e `admin-after-light-1366.png`. Os scripts usam apenas autenticação QA local e respostas administrativas interceptadas; não incluem dados do operador.

## Financeiro e PWA

FINANCE_TABLE_REFINEMENT = NOT_REQUIRED. A inspeção reaproveitou as matrizes sintéticas do release anterior: a tabela de 11 colunas mantinha ações acessíveis e scroll localizado. Não há evidência suficiente de excesso evitável que justifique alterar o Financeiro nesta etapa.

Conforme relato físico do operador: aviso de atualização, ação de atualizar, sessão/tema, sticky do Financeiro Light e carregamento do Financeiro passaram. O ícone na instalação antiga falhou; após reinstalação, o ícone correto passou a aparecer. O problema no dispositivo foi resolvido, mas a causa raiz e a atualização automática do ícone permanecem inconclusivas. Nenhum arquivo PWA foi alterado.

## Controles e próximos passos

Lint aprovado excluindo somente diretórios locais de builds temporários, build de produção local aprovado, teste direcionado existente aprovado, `git diff --check` aprovado e matriz visual sintética aprovada. A landing, os assets comerciais, o banco, autenticação, infraestrutura e regras financeiras não foram alterados. Custo recorrente adicional: R$ 0,00.

Checkpoint complementar e autorização específica para publicação ainda necessários. Após eventual release, solicitar apenas a conferência da tabela de Administração; não repetir a validação física do PWA. Os builds e perfis locais permanecem preservados para cleanup seguro após o encerramento.
