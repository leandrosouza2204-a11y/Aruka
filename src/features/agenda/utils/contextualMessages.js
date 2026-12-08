import { eventDateKey, formatAgendaTime } from './agendaDate.js';

function dateAndTime(value) {
  const key = eventDateKey(value);
  return { data: key.split('-').reverse().join('/'), horario: formatAgendaTime(value) };
}

export function contextualAgendaMessage(kind, studentName, event, previous) {
  const nome = String(studentName || '').trim().split(/\s+/)[0] || 'aluno';
  const atual = dateAndTime(event.inicio);
  if (kind === 'confirmacao') return `Oi, ${nome}! Tudo bem?\n\nPassando para confirmar nossa aula de ${atual.data}, às ${atual.horario}.\n\nVocê consegue me confirmar sua presença para eu me organizar por aqui?`;
  if (kind === 'cancelamento') return `Oi, ${nome}!\n\nPassando para informar que nossa aula de ${atual.data}, às ${atual.horario}, foi cancelada.\n\nPodemos combinar um novo horário conforme nossa disponibilidade.`;
  if (kind === 'reagendamento' && previous?.inicio) {
    const anterior = dateAndTime(previous.inicio);
    return `Oi, ${nome}!\n\nNossa aula que estava marcada para ${anterior.data}, às ${anterior.horario}, foi reagendada para ${atual.data}, às ${atual.horario}.\n\nMe confirma, por favor, se esse horário está adequado para você!`;
  }
  throw new Error('Contexto insuficiente para preparar a mensagem.');
}
