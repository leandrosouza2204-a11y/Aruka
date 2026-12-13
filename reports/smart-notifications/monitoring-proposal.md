# Datas programadas de acompanhamento

Contrato aprovado pelo operador na retomada do checkpoint `42ad0b6`. Treinos usa `data_revisao` como última revisão e apresenta `data_fim` no contexto de conclusão. Avaliações registra `data_avaliacao` em atendimentos realizados. O check-in existente serve a lembretes periódicos definidos pelo profissional.

- Disponibilizar dois campos opcionais por aluno em Preferências de notificações, na seção Acompanhamento. Cada campo permite definir, alterar e remover a data de forma independente.
- Persistir um compromisso por aluno e tipo em uma estrutura de agendamentos pontuais, com proprietário validado contra o aluno e acesso limitado ao profissional ativo. A data será vazia para alunos existentes. Check-ins periódicos continuam usando sua estrutura atual.
- Gerar um lembrete interno ao profissional na data informada, às 9h de São Paulo, seguindo o horário já adotado nos check-ins. Reutilizar filtros, preferências, fila, expiração e proteção de entrega do Aruka. O link leva ao aluno correspondente.
- Validar a data atual do agendamento antes da materialização e da entrega. Ao alterar ou retirar a data, cancelar entregas pendentes e manter no histórico o aviso anterior como situação atualizada. Cada versão de agendamento produz no máximo um lembrete.
- Usar apenas a data escolhida pelo profissional. O agendamento fica vazio até uma ação explícita, sem preenchimento automático, periodicidade, alteração retroativa de histórico ou inferência de execução.

Os mesmos controles ficam disponíveis nos detalhes do aluno. A segunda data é apresentada como próxima avaliação física.

## Implementação local

A migration `20261212153002` cria uma linha por aluno e tipo somente após o primeiro agendamento. A retirada da data mantém a linha com data vazia e incrementa a versão. O servidor aceita de hoje em São Paulo até 1º de janeiro de 2200. O motor considera o agendamento das 9h até o fim do dia escolhido. Se a data de hoje for registrada após as 9h, o próximo ciclo do mesmo dia pode gerar o aviso.

Alteração ou remoção resolve o aviso anterior, cancela eventual entrega pendente e invalida a versão para novas reservas. A Central continua disponível com o transporte desativado. Os dois pontos da interface usam o mesmo componente e serviço. A gravação verifica a versão carregada para preservar alterações concorrentes.
