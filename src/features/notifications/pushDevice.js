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

export async function listPushDevices(accessToken) {
  const request = supabase.rpc('smart_push_devices');
  if (accessToken) request.setHeader('Authorization', `Bearer ${accessToken}`);
  const { data, error } = await request;
  if (error) throw error;
  return data;
}

export async function clearPushBinding(userId, diagnostic) {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return;
  diagnostic?.begin('device-storage', 'binding.read-before-clear');
  const current = await binding();
  diagnostic?.end({ bindingExists: Boolean(current), sameOwner: Boolean(userId && current?.owner === userId) });
  if (!current || (userId && current.owner === userId)) return;
  diagnostic?.begin('device-storage', 'binding.delete');
  await (await caches.open(cacheName)).delete(bindingPath);
  diagnostic?.end();
  diagnostic?.begin('device-storage', 'getRegistration.clear');
  const registration = await navigator.serviceWorker.getRegistration();
  diagnostic?.end(diagnostic.registrationFacts(registration));
  if (!registration) return;
  diagnostic?.begin('device-storage', 'getNotifications.clear');
  const notices = await registration.getNotifications();
  for (const notice of notices) {
    if (notice.tag.startsWith('aruka:')) notice.close();
  }
  diagnostic?.end();
  diagnostic?.begin('device-storage', 'getSubscription.clear');
  const subscription = await registration.pushManager?.getSubscription();
  diagnostic?.end({ subscriptionExists: Boolean(subscription) });
  if (subscription) {
    diagnostic?.begin('device-storage', 'unsubscribe.clear');
    const removed = await subscription.unsubscribe();
    diagnostic?.end({ unsubscribeResult: removed });
  }
}

export async function revokePushDevice(id) {
  const current = await binding();
  if (current?.id === id) await clearPushBinding();
  const { error } = await supabase.rpc('smart_push_revoke', { p_id: id });
  if (error) throw error;
}

export async function activatePushDevice(diagnostic) {
  diagnostic?.begin('availability', 'availability', {
    secureContext: Boolean(window.isSecureContext), notificationAvailable: 'Notification' in window,
    serviceWorkerAvailable: 'serviceWorker' in navigator, pushManagerAvailable: 'PushManager' in window,
    cacheAvailable: 'caches' in window, configured: Boolean(import.meta.env?.VITE_WEB_PUSH_VAPID_PUBLIC_KEY),
  });
  const available = pushAvailability();
  diagnostic?.end({ availability: available, permission: window.Notification?.permission });
  if (!['default', 'granted'].includes(available)) {
    diagnostic?.finish(available);
    return available;
  }

  let stage = 'permission';
  try {
    diagnostic?.begin(stage, 'requestPermission', { permission: available });
    const permission = available === 'granted' ? 'granted' : await Notification.requestPermission();
    diagnostic?.end({ permission });
    if (permission !== 'granted') {
      diagnostic?.finish(permission);
      return permission;
    }

    stage = 'session';
    diagnostic?.begin(stage, 'getUser.initial');
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw authError ?? new Error('Session required');
    diagnostic?.end({ userPresent: Boolean(user) });

    stage = 'device-storage';
    await clearPushBinding(user.id, diagnostic);

    stage = 'service-worker';
    diagnostic?.begin(stage, 'getRegistration');
    const registration = await navigator.serviceWorker.getRegistration();
    diagnostic?.end(diagnostic.registrationFacts(registration));
    diagnostic?.begin(stage, 'validateRegistration', diagnostic.registrationFacts(registration));
    if (!registration?.active) throw new Error('Service worker inactive');
    diagnostic?.end();

    stage = 'configuration';
    diagnostic?.begin(stage, 'decodeVapidKey');
    const publicKey = import.meta.env.VITE_WEB_PUSH_VAPID_PUBLIC_KEY;
    const bytes = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')), value => value.charCodeAt(0));
    diagnostic?.end();

    stage = 'browser-subscription';
    diagnostic?.begin(stage, 'getSubscription');
    let subscription = await registration.pushManager.getSubscription();
    diagnostic?.end({ subscriptionExists: Boolean(subscription) });
    if (subscription) {
      stage = 'device-storage';
      diagnostic?.begin(stage, 'binding.read-for-owner');
      const bound = await binding();
      diagnostic?.end({ bindingExists: Boolean(bound), sameOwner: bound?.owner === user.id });
      stage = 'browser-subscription';
      diagnostic?.begin(stage, 'compareKeyAndOwner');
      const oldKey = new Uint8Array(subscription.options.applicationServerKey ?? []);
      const sameOwner = bound?.owner === user.id;
      const keyCompatible = oldKey.length === bytes.length && !oldKey.some((value, index) => value !== bytes[index]);
      const replacementNeeded = !sameOwner || !keyCompatible;
      diagnostic?.end({ sameOwner, keyCompatible, replacementNeeded });
      if (replacementNeeded) {
        diagnostic?.begin(stage, 'unsubscribe');
        const removed = await subscription.unsubscribe();
        diagnostic?.end({ unsubscribeResult: removed });
        // A subscription can be deactivated concurrently before unsubscribe resolves.
        // Only continue when the browser confirms that no subscription remains.
        if (!removed) {
          diagnostic?.begin(stage, 'getSubscription.after-unsubscribe');
          const remaining = await registration.pushManager.getSubscription();
          diagnostic?.end({ remainingSubscription: Boolean(remaining) });
          diagnostic?.begin(stage, 'validateReplacement', { remainingSubscription: Boolean(remaining) });
          if (remaining) throw new Error('Could not replace subscription');
          diagnostic?.end();
        }
        subscription = null;
      }
    }
    if (subscription == null) {
      diagnostic?.begin(stage, 'subscribe');
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
      diagnostic?.end({ subscriptionExists: Boolean(subscription) });
    }
    diagnostic?.begin(stage, 'serializeSubscription');
    const { endpoint, keys } = subscription.toJSON();
    diagnostic?.end({ payloadComplete: Boolean(endpoint && keys?.p256dh && keys?.auth) });

    stage = 'session';
    diagnostic?.begin(stage, 'getSession');
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session?.access_token) throw sessionError ?? new Error('Session required');
    diagnostic?.end({ sessionPresent: Boolean(session?.access_token) });
    diagnostic?.begin(stage, 'getUser.registration');
    const { data: { user: registrationUser }, error: verificationError } = await supabase.auth.getUser(session.access_token);
    if (verificationError) throw verificationError;
    diagnostic?.end({ userPresent: Boolean(registrationUser) });
    diagnostic?.begin(stage, 'validateIdentity', { identityChanged: registrationUser?.id !== user.id });
    if (registrationUser?.id !== user.id) throw new Error('Account changed');
    diagnostic?.end();

    // Use the token verified for this enrollment. The SDK's current session
    // can change while an asynchronous native operation or RPC is in flight.
    stage = 'server-registration';
    diagnostic?.begin(stage, 'rpc.build');
    const request = supabase.rpc('smart_push_register', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth })
      .setHeader('Authorization', `Bearer ${session.access_token}`);
    diagnostic?.end();
    diagnostic?.begin(stage, 'rpc.dispatch', { rpcDispatched: true });
    const response = await request;
    diagnostic?.end();
    const { data: id, error } = response;
    diagnostic?.begin(stage, 'rpc.response', { rpcSucceeded: !error, httpStatus: response.status });
    if (error) throw error;
    diagnostic?.end();

    stage = 'session';
    diagnostic?.begin(stage, 'getUser.final');
    const { data: { user: verified } } = await supabase.auth.getUser();
    diagnostic?.end({ userPresent: Boolean(verified) });
    diagnostic?.begin(stage, 'validateFinalIdentity', { identityChanged: verified?.id !== user.id });
    if (verified?.id !== user.id) {
      diagnostic?.end();
      diagnostic?.begin(stage, 'unsubscribe.account-changed');
      const removed = await subscription.unsubscribe();
      diagnostic?.end({ unsubscribeResult: removed });
      diagnostic?.begin(stage, 'validateFinalIdentity', { identityChanged: true });
      throw new Error('Account changed');
    }
    diagnostic?.end();

    stage = 'device-storage';
    diagnostic?.begin(stage, 'binding.write');
    await (await caches.open(cacheName)).put(bindingPath, new Response(JSON.stringify({ id, owner: user.id })));
    diagnostic?.end({ bindingWritten: true });
    diagnostic?.finish('activated');
    return 'activated';
  } catch (error) {
    diagnostic?.fail(error);
    throw new PushEnrollmentError(stage, error);
  }
}
