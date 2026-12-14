# G14.R.1 — seletores de horário da Agenda

O operador confirmou a correção visual e o cancelamento sem alteração do G14.R em 14/12/2026. Solicitou o padrão de Hora e Minuto de **Agenda > Novo compromisso**. A aceitação física de persistência e sessão segue pendente. [G14.R](g14r-quiet-hours.md)

O formulário de criação e edição da Agenda usa `AgendaTimePicker`, um `fieldset` rotulado com dois `select` nativos, separados visualmente por dois-pontos. Os controles usam as classes `agenda-time-picker` e `agenda-time-picker-controls`, dimensões de toque a partir de 44 CSS px e as superfícies e estados de foco dos temas Premium. As opções vão de 00 a 23 e de 00 a 59. O navegador e o sistema operacional renderizam a lista aberta.

As preferências usam o mesmo componente para Início e Fim. Os dois valores obrigatórios mantêm o foco no seletor ao mudar uma opção e são atualizados no formulário até **Salvar preferências**. A Agenda conserva sua seleção parcial, a sugestão de término e os fluxos de criação e edição. A limpeza removeu o editor intermediário e suas regras exclusivas. O modal conserva safe area, altura dinâmica, rolagem do corpo e foco. O tratamento de horários iguais e de intervalos à meia-noite permanece a cargo das regras existentes.

O baseline em produção é o merge `e23d0cd239cca9beb2ac2ad50b79cd3dcecce539`, deployment `dpl_8uVprh2YRatz4eR96nzkrbBXbUrZ`, referência imediata de recuperação. Foram verificadas 58 migrations, as duas colunas de horário originais e zero jobs e entradas da missão no Vault. O Preview automático fica desabilitado para a branch corretiva, que compartilha a configuração do Supabase de produção. O CI obrigatório e o deployment da `main` permanecem disponíveis.

## QA dirigido

- Vite build, ESLint dirigido, 25 testes Node e `git diff --check` aprovados.
- O Chrome autenticado carregou 22:00–08:00, enumerou todos os valores de hora e minuto, abriu e fechou a lista nativa com Escape, navegou por teclado e conservou foco ao mudar a opção. Os ensaios cobriram 00:00 e 23:59, alteração independente, descarte, 22:07–08:00 salvo e preservação da sessão após recarga. A Central abriu com suas notificações sintéticas e o check-in periódico às 9h seguiu acessível.
- A Agenda criou um compromisso pessoal sintético 09:13–10:13 com sugestão de término e o editou para 09:13–10:29. O ensaio usou exclusivamente Auth e PostgREST da stack de QA isolada.
- Os quatro controles ficaram lado a lado por campo, sem sobreposição ou rolagem horizontal, com dimensões mínimas de 44 × 44 CSS px e acesso a **Salvar preferências** nas 12 combinações de largura e tema. Seis imagens em 320, 390 e 1366 px registram o resultado em emulação. A lista nativa do PWA no Android será validada fisicamente. [Inventário, medidas e hashes](screenshots/g14r1/inventory.json)
