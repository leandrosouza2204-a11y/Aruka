import { agendaRange, localDateTimeToIso } from './agendaDate.js';

// Input must contain the complete result set, not a page of it.
export function summarizeAttendanceMonth(events, changes, monthKey, now = new Date()) {
  const range = agendaRange(`${monthKey}-01`, 'mes');
  const start = Date.parse(localDateTimeToIso(range.startKey, '00:00'));
  const end = Date.parse(localDateTimeToIso(range.endKey, '00:00'));
  const instant = new Date(now).getTime();
  const unique = new Map(events.filter(item => item.tipo === 'atendimento' && Date.parse(item.inicio) >= start && Date.parse(item.inicio) < end).map(item => [item.id, item]));
  const rows = [...unique.values()];
  const previstos = rows.filter(item => ['agendado', 'confirmado', 'concluido', 'falta'].includes(item.status));
  const realizados = rows.filter(item => item.status === 'concluido');
  const faltas = rows.filter(item => item.status === 'falta');
  const cancelados = rows.filter(item => item.status === 'cancelado');
  const pendentes = previstos.filter(item => ['agendado', 'confirmado'].includes(item.status) && Date.parse(item.fim) <= instant);
  const encerrados = previstos.filter(item => Date.parse(item.fim) <= instant);
  const realizadosEncerrados = realizados.filter(item => Date.parse(item.fim) <= instant);
  const faltasEncerradas = faltas.filter(item => Date.parse(item.fim) <= instant);
  const reschedules = new Set(changes.filter(item => item.tipo === 'reagendamento' && Date.parse(item.ocorrido_em) >= start && Date.parse(item.ocorrido_em) < end).map(item => item.id));
  const ratio = (n, d) => d ? 100 * n / d : null;
  const hours = list => list.reduce((sum, item) => sum + Math.max(0, Date.parse(item.fim) - Date.parse(item.inicio)), 0) / 3600000;
  const inconsistentes = rows.filter(item =>
    (item.status === 'concluido' && Date.parse(item.inicio) > instant)
    || (item.status === 'falta' && Date.parse(item.fim) > instant));
  return {
    previstas: previstos.length, realizadas: realizados.length, faltas: faltas.length,
    cancelamentos: cancelados.length, pendentes: pendentes.length, reagendamentos: reschedules.size,
    taxaRealizacao: ratio(realizadosEncerrados.length, encerrados.length),
    presencaObservada: ratio(realizadosEncerrados.length, realizadosEncerrados.length + faltasEncerradas.length),
    ocupacao: null,
    frequenciaObservada: realizados.length,
    horasPlanejadas: hours(previstos),
    horasRealizadas: hours(realizados),
    horasFuturas: hours(previstos.filter(item => ['agendado', 'confirmado'].includes(item.status) && Date.parse(item.inicio) > instant)),
    inconsistenciasTemporais: inconsistentes.length,
  };
}
