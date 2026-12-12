import { supabase } from '../../services/supabase.js';

const table = () => supabase.from('smart_monitoring_schedules');
const fields = 'id,kind,scheduled_on,version';

export function monitoringToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo', dateStyle: 'short' }).format(new Date());
}

export async function listMonitoringSchedules(studentId, signal) {
  const { data, error } = await table().select(fields).eq('aluno_id', studentId).abortSignal(signal);
  if (error) throw error;
  return data;
}

export async function saveMonitoringSchedule(studentId, kind, scheduledOn, current) {
  const write = current
    ? table().update({ scheduled_on: scheduledOn }).eq('id', current.id).eq('aluno_id', studentId).eq('version', current.version)
    : table().insert({ aluno_id: studentId, kind, scheduled_on: scheduledOn });
  const { data, error } = await write.select(fields).maybeSingle();
  if (error?.code === '23505' || (!error && !data)) return { conflict: true };
  if (error) throw error;
  return { schedule: data };
}
