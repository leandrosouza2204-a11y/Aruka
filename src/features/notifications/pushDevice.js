import { supabase } from '../../services/supabase.js';

const cacheName = 'aruka-push-device-v1';
const bindingPath = '/__aruka_push_binding__';

export class PushEnrollmentError extends Error {
  constructor(stage, cause) {
    super('Web Push enrollment failed', { cause });
    this.stage = stage;
  }
}

export function pushAvailability() {
  if (!window.isSecureContext || !('Notification' in window) ||
      !('PushManager' in window) || !('serviceWorker' in navigator) || !('caches' in window)) return 'unsupported';
  if (!import.meta.env?.VITE_WEB_PUSH_VAPID_PUBLIC_KEY) return 'unconfigured';
  return Notification.permission;
}

async function binding() {
  if (!('caches' in window)) return null;
  const response = await (await caches.open(cacheName)).match(bindingPath);
  return response ? await response.json() : null;
}

export async function listPushDevices() {
  const { data, error } = await supabase.rpc('smart_push_devices');
  if (error) throw error;
  return data;
}

export async function clearPushBinding(userId) {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return;
  const current = await binding();
  if (!current || (userId && current.owner === userId)) return;
  await (await caches.open(cacheName)).delete(bindingPath);
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  const notices = await registration.getNotifications();
  for (const notice of notices) {
    if (notice.tag.startsWith('aruka:')) notice.close();
  }
  const subscription = await registration.pushManager?.getSubscription();
  await subscription?.unsubscribe();
}

export async function revokePushDevice(id) {
  const current = await binding();
  if (current?.id === id) await clearPushBinding();
  const { error } = await supabase.rpc('smart_push_revoke', { p_id: id });
  if (error) throw error;
}

export async function activatePushDevice() {
  const available = pushAvailability();
  if (!['default', 'granted'].includes(available)) return available;

  let stage = 'permission';
  try {
    const permission = available === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') return permission;

    stage = 'session';
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw authError ?? new Error('Session required');

    stage = 'device-storage';
    await clearPushBinding(user.id);

    stage = 'service-worker';
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration?.active) throw new Error('Service worker inactive');

    stage = 'configuration';
    const publicKey = import.meta.env.VITE_WEB_PUSH_VAPID_PUBLIC_KEY;
    const bytes = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')), value => value.charCodeAt(0));

    stage = 'browser-subscription';
    let subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      stage = 'device-storage';
      const bound = await binding();
      stage = 'browser-subscription';
      const oldKey = new Uint8Array(subscription.options.applicationServerKey ?? []);
      if (bound?.owner !== user.id || oldKey.length !== bytes.length || oldKey.some((value, index) => value !== bytes[index])) {
        const removed = await subscription.unsubscribe();
        // A subscription can be deactivated concurrently before unsubscribe resolves.
        // Only continue when the browser confirms that no subscription remains.
        if (!removed && await registration.pushManager.getSubscription()) {
          throw new Error('Could not replace subscription');
        }
        subscription = null;
      }
    }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
    const { endpoint, keys } = subscription.toJSON();

    stage = 'session';
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session?.access_token) throw sessionError ?? new Error('Session required');
    const { data: { user: registrationUser }, error: verificationError } = await supabase.auth.getUser(session.access_token);
    if (verificationError || registrationUser?.id !== user.id) throw verificationError ?? new Error('Account changed');

    // Use the token verified for this enrollment. The SDK's current session
    // can change while an asynchronous native operation or RPC is in flight.
    stage = 'server-registration';
    const { data: id, error } = await supabase.rpc('smart_push_register', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth })
      .setHeader('Authorization', `Bearer ${session.access_token}`);
    if (error) throw error;

    stage = 'session';
    const { data: { user: verified } } = await supabase.auth.getUser();
    if (verified?.id !== user.id) {
      await subscription.unsubscribe();
      throw new Error('Account changed');
    }

    stage = 'device-storage';
    await (await caches.open(cacheName)).put(bindingPath, new Response(JSON.stringify({ id, owner: user.id })));
    return 'activated';
  } catch (error) {
    throw new PushEnrollmentError(stage, error);
  }
}
