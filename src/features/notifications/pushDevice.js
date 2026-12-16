import { supabase } from '../../services/supabase.js';

const cacheName = 'aruka-push-device-v1';
const bindingPath = '/__aruka_push_binding__';

// Temporary fields for the directed Android qualification. Only fixed labels
// and state flags may reach the interface.
const nativeErrorNames = new Set([
  'AbortError', 'InvalidAccessError', 'InvalidCharacterError', 'InvalidStateError',
  'NetworkError', 'NotAllowedError', 'NotFoundError', 'NotSupportedError',
  'QuotaExceededError', 'SecurityError', 'TimeoutError',
]);
const nativeReasons = [
  [/could not connect to push server|a network error occurred/i, 'O navegador informou falha de conexão com o serviço Push.'],
  [/push service not available/i, 'O navegador informou que o serviço Push está indisponível.'],
  [/push service error/i, 'O navegador informou erro do serviço Push.'],
  [/permission denied/i, 'O navegador informou permissão negada para o serviço Push.'],
  [/storage (?:error|corrupt)/i, 'O navegador informou falha de armazenamento da inscrição.'],
  [/different applicationServerKey/i, 'O navegador informou que já existe uma inscrição com outra chave.'],
  [/no Service Worker/i, 'O navegador informou ausência de service worker.'],
  [/registration limit has been reached/i, 'O navegador informou que o limite de inscrições foi atingido.'],
  [/could not retrieve the public key|missing applicationServerKey/i, 'O navegador informou que a chave pública não estava disponível.'],
];
const workerStates = new Set(['installing', 'installed', 'activating', 'activated', 'redundant']);

export class PushEnrollmentError extends Error {
  constructor(stage, diagnostic, error) {
    super('Web Push enrollment failed');
    this.stage = stage;
    if (diagnostic.operation === 'subscribe()') diagnostic.creation = 'falhou';
    if (diagnostic.operation === 'unsubscribe()' && diagnostic.removal === 'em andamento') {
      diagnostic.removal = 'falhou';
    }
    const native = error instanceof DOMException;
    const reason = native && nativeReasons.find(([pattern]) => pattern.test(error.message));
    this.diagnostic = {
      ...diagnostic,
      exception: native && nativeErrorNames.has(error.name) ? error.name : 'sem DOMException reconhecida',
      reason: reason ? reason[1] : 'Sem detalhe nativo reconhecido.',
    };
  }
}

function recordWorker(diagnostic, registration) {
  const state = registration?.active?.state;
  diagnostic.workerState = workerStates.has(state) ? state : 'sem worker ativo';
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

export async function clearPushBinding(userId, diagnostic) {
  if (!('serviceWorker' in navigator) || !('caches' in window)) return;
  const current = await binding();
  if (!current || (userId && current.owner === userId)) return;
  await (await caches.open(cacheName)).delete(bindingPath);
  if (diagnostic) diagnostic.operation = 'getRegistration()';
  const registration = await navigator.serviceWorker.getRegistration();
  if (diagnostic) recordWorker(diagnostic, registration);
  if (!registration) return;
  if (diagnostic) diagnostic.operation = 'getNotifications()';
  const notices = await registration.getNotifications();
  for (const notice of notices) {
    if (notice.tag.startsWith('aruka:')) notice.close();
  }
  if (diagnostic) diagnostic.operation = 'getSubscription()';
  const subscription = await registration.pushManager?.getSubscription();
  if (!subscription) {
    if (diagnostic) diagnostic.hadSubscription = false;
    return;
  }
  if (diagnostic) {
    diagnostic.hadSubscription = true;
    diagnostic.operation = 'unsubscribe()';
    diagnostic.removal = 'em andamento';
  }
  const removed = await subscription.unsubscribe();
  if (diagnostic) diagnostic.removal = removed ? 'concluída' : 'retornou false';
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

  const diagnostic = {
    operation: 'requestPermission()',
    workerState: 'não verificado',
    hadSubscription: null,
    compatibleKey: null,
    removal: 'não executada',
    creation: 'não executada',
    payloadComplete: null,
  };
  let stage = 'permission';
  try {
    const permission = available === 'granted' ? 'granted' : await Notification.requestPermission();
    if (permission !== 'granted') return permission;

    stage = 'session';
    diagnostic.operation = 'getUser()';
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) throw authError ?? new Error('Session required');

    stage = 'device-storage';
    diagnostic.operation = 'leitura do vínculo local';
    await clearPushBinding(user.id, diagnostic);

    stage = 'service-worker';
    diagnostic.operation = 'getRegistration()';
    const registration = await navigator.serviceWorker.getRegistration();
    recordWorker(diagnostic, registration);
    if (!registration?.active) throw new Error('Service worker inactive');

    stage = 'configuration';
    diagnostic.operation = 'leitura da chave VAPID';
    const publicKey = import.meta.env.VITE_WEB_PUSH_VAPID_PUBLIC_KEY;
    const bytes = Uint8Array.from(atob(publicKey.replaceAll('-', '+').replaceAll('_', '/')), value => value.charCodeAt(0));

    stage = 'browser-subscription';
    diagnostic.operation = 'getSubscription()';
    let subscription = await registration.pushManager.getSubscription();
    diagnostic.hadSubscription = Boolean(subscription) || diagnostic.hadSubscription === true;
    if (subscription) {
      stage = 'device-storage';
      diagnostic.operation = 'leitura do vínculo local';
      const bound = await binding();
      stage = 'browser-subscription';
      diagnostic.operation = 'comparação de applicationServerKey';
      const oldKey = new Uint8Array(subscription.options.applicationServerKey ?? []);
      diagnostic.compatibleKey = oldKey.length === bytes.length && oldKey.every((value, index) => value === bytes[index]);
      if (bound?.owner !== user.id || !diagnostic.compatibleKey) {
        diagnostic.operation = 'unsubscribe()';
        diagnostic.removal = 'em andamento';
        const removed = await subscription.unsubscribe();
        diagnostic.removal = removed ? 'concluída' : 'retornou false';
        if (!removed) throw new Error('Could not replace subscription');
        subscription = null;
      }
    }
    if (!subscription) {
      diagnostic.operation = 'subscribe()';
      subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
      diagnostic.creation = 'concluída';
    }
    diagnostic.operation = 'toJSON()';
    const { endpoint, keys } = subscription.toJSON();
    diagnostic.payloadComplete = Boolean(endpoint && keys?.p256dh && keys?.auth);

    stage = 'server-registration';
    diagnostic.operation = 'smart_push_register';
    const { data: id, error } = await supabase.rpc('smart_push_register', { p_endpoint: endpoint, p_p256dh: keys?.p256dh, p_auth: keys?.auth });
    if (error) throw error;

    stage = 'session';
    diagnostic.operation = 'getUser() após cadastro';
    const { data: { user: verified } } = await supabase.auth.getUser();
    if (verified?.id !== user.id) {
      await subscription.unsubscribe();
      throw new Error('Account changed');
    }

    stage = 'device-storage';
    diagnostic.operation = 'gravação do vínculo local';
    await (await caches.open(cacheName)).put(bindingPath, new Response(JSON.stringify({ id, owner: user.id })));
    return 'activated';
  } catch (error) {
    throw new PushEnrollmentError(stage, diagnostic, error);
  }
}
