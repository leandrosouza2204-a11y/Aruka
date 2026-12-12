import { supabase } from '../../services/supabase.js';

const notifications = () => supabase.from('smart_notifications');

function visible(query, now) {
  return query.is('dismissed_at', null).or('snoozed_until.is.null,snoozed_until.lte.' + now);
}

export async function unreadNotificationCount(signal) {
  const now = new Date().toISOString();
  const { count, error } = await visible(notifications().select('id', { count: 'exact', head: true }), now)
    .is('read_at', null).is('resolved_at', null).abortSignal(signal);
  if (error) throw error;
  return count;
}

export async function listNotifications(filter, cursor, signal) {
  const now = new Date().toISOString();
  let query = visible(notifications().select('id,category,event_type,title,body,target_path,created_at,read_at,resolved_at'), now);
  if (filter === 'unread') query = query.is('read_at', null).is('resolved_at', null);
  else if (filter !== 'all') query = query.eq('category', filter);
  if (cursor) {
    query = query.or('created_at.lt.' + cursor.created_at + ',and(created_at.eq.' + cursor.created_at + ',id.lt.' + cursor.id + ')');
  }
  const { data, error } = await query.order('created_at', { ascending: false }).order('id', { ascending: false })
    .limit(21).abortSignal(signal);
  if (error) throw error;
  const items = data.slice(0, 20);
  return { items, next: data.length > 20 ? items.at(-1) : null };
}

export async function updateNotification(id, action) {
  const now = new Date();
  const timestamp = now.toISOString();
  const patch = action === 'snooze' ? { snoozed_until: new Date(now.getTime() + 3600000).toISOString() } :
    action === 'dismiss' ? { dismissed_at: timestamp } : { read_at: timestamp };
  const query = notifications().update(patch);
  const { error } = await (id ? query.eq('id', id) : visible(query.is('read_at', null), timestamp));
  if (error) throw error;
}

const fields = 'agenda_enabled,financeiro_enabled,alunos_enabled,push_enabled,quiet_start,quiet_end,confirmation_lead_minutes,reinforcement_lead_minutes,upcoming_lead_minutes,classification_enabled,contract_lead_days,contract_expired_enabled,installment_overdue_enabled';
export const defaultPreferences = {
  agenda_enabled: true, financeiro_enabled: true, alunos_enabled: true, push_enabled: false,
  quiet_start: '22:00', quiet_end: '07:00', confirmation_lead_minutes: 2880,
  reinforcement_lead_minutes: 1440, upcoming_lead_minutes: 120, classification_enabled: true,
  contract_lead_days: [7, 3, 1], contract_expired_enabled: true, installment_overdue_enabled: true,
};

export async function loadPreferences(signal) {
  const { data, error } = await supabase.from('smart_notification_preferences').select(fields).abortSignal(signal).maybeSingle();
  if (error) throw error;
  return data ?? { ...defaultPreferences };
}

export async function savePreferences(preferences) {
  const { error } = await supabase.from('smart_notification_preferences')
    .upsert(preferences, { onConflict: 'professional_id' });
  if (error) throw error;
}
