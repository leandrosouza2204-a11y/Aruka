export const agendaLeadFields = [
  ['confirmation_lead_minutes', 'Primeira confirmação', 10080],
  ['reinforcement_lead_minutes', 'Reforço de confirmação', 10080],
  ['upcoming_lead_minutes', 'Próximo atendimento', 1440],
];

export const agendaLeadUnits = [
  ['minutes', 'Minutos', 1],
  ['hours', 'Horas', 60],
  ['days', 'Dias', 1440],
];

export function formatAgendaLeads(preferences) {
  return Object.fromEntries(agendaLeadFields.map(([key]) => {
    const minutes = preferences[key];
    const hours = minutes > 0 && minutes % 60 === 0;
    return [key, { amount: String(hours ? minutes / 60 : minutes), unit: hours ? 'hours' : 'minutes' }];
  }));
}

export function parseAgendaLeads(editor) {
  const minutes = {};
  for (const [key, , max] of agendaLeadFields) {
    const { amount, unit } = editor[key];
    const match = /^(\d{1,5})(?:\.(\d{1,10}))?$/.exec(amount);
    const factor = agendaLeadUnits.find(([name]) => name === unit)?.[2];
    if (!match || !factor) return null;
    const fraction = match[2] ?? '';
    const scale = 10n ** BigInt(fraction.length);
    const numerator = BigInt(match[1] + fraction) * BigInt(factor);
    if (numerator % scale !== 0n || numerator > BigInt(max) * scale) return null;
    minutes[key] = Number(numerator / scale);
  }
  const first = minutes.confirmation_lead_minutes;
  const followup = minutes.reinforcement_lead_minutes;
  return first && followup >= first ? null : minutes;
}
