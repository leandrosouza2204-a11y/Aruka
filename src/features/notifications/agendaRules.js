import { selectReminderWindow } from './timeRules.js';

/** Pure eligibility preview. Persistence and revalidation must happen in the worker. */
export function evaluateAgendaReminder(appointment, now, options = {}) {
  const current = new Date(now).getTime();
  const starts = new Date(appointment?.inicio).getTime();
  const ends = new Date(appointment?.fim).getTime();
  if (!appointment?.id || !appointment?.profissional_id || appointment.tipo !== 'atendimento' ||
      !Number.isFinite(current) || !Number.isFinite(starts) || !Number.isFinite(ends) || ends <= starts) return [];
  const result = [];
  const status = appointment.status;
  if (status === 'agendado' && current < starts) {
    const lead = selectReminderWindow(starts, current, options.confirmationMinutes ?? [2880, 1440]);
    if (lead !== null) result.push({ type: 'confirmation_pending', leadMinutes: lead });
  }
  if ((status === 'agendado' || status === 'confirmado') && current < starts) {
    const lead = selectReminderWindow(starts, current, [options.upcomingMinutes ?? 120]);
    if (lead !== null) result.push({ type: 'upcoming', leadMinutes: lead });
  }
  const activated = new Date(options.activatedAt).getTime();
  if ((status === 'agendado' || status === 'confirmado') && current >= ends && Number.isFinite(activated) && ends >= activated) {
    result.push({ type: 'classification_pending', leadMinutes: 0 });
  }
  return result;
}
