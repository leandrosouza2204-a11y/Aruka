/** Time rules use instants; quiet hours are evaluated in the professional's zone. */
export function isQuietTime(instant, start = '22:00', end = '07:00', timeZone = 'America/Sao_Paulo') {
  const parse = value => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new RangeError('Invalid quiet time');
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  };
  const from = parse(start);
  const until = parse(end);
  if (from === until) return false;
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(instant);
  const current = Number(parts.find(part => part.type === 'hour').value) * 60 + Number(parts.find(part => part.type === 'minute').value);
  return from < until ? current >= from && current < until : current >= from || current < until;
}

/** Return only the most imminent elapsed reminder window, never a past event. */
export function selectReminderWindow(eventAt, now, leadMinutes) {
  const remaining = (new Date(eventAt).getTime() - new Date(now).getTime()) / 60000;
  if (!Number.isFinite(remaining) || remaining <= 0) return null;
  const eligible = leadMinutes.filter(value => Number.isFinite(value) && value > 0 && value >= remaining);
  return eligible.length ? Math.min(...eligible) : null;
}
