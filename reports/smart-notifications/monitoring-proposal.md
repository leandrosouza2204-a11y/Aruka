# Datas programadas de acompanhamento

Proposta para aprovação do operador. Treinos usa `data_revisao` como última revisão e apresenta `data_fim` no contexto de conclusão. Avaliações registra `data_avaliacao` em atendimentos realizados. O check-in existente serve a lembretes periódicos definidos pelo profissional. A inspeção não encontrou fonte explícita para a próxima revisão de treino ou a próxima reavaliação.

- Disponibilizar dois campos opcionais por aluno em Preferências de notificações, na seção Acompanhamento. Cada campo permite definir, alterar e remover a data de forma independente.
- Persistir um compromisso por aluno e tipo em uma estrutura de agendamentos pontuais, com proprietário validado contra o aluno e acesso limitado ao profissional ativo. A data será vazia para alunos existentes. Check-ins periódicos continuam usando sua estrutura atual.
- Gerar um lembrete interno ao profissional na data informada, às 9h de São Paulo, seguindo o horário já adotado nos check-ins. Reutilizar filtros, preferências, fila, expiração e proteção de entrega do Aruka. O link leva ao aluno correspondente.
- Validar a data atual do agendamento antes da materialização e da entrega. Ao alterar ou retirar a data, cancelar entregas pendentes e manter no histórico o aviso anterior como situação atualizada. Cada versão de agendamento produz no máximo um lembrete.
- Usar apenas a data escolhida pelo profissional. O agendamento fica vazio até uma ação explícita, sem preenchimento automático, periodicidade, alteração retroativa de histórico ou inferência de execução.

A decisão necessária é aprovar a nova estrutura e a regra de data pontual para cada tipo antes de implementar G5.
