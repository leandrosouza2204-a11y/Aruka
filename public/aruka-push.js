const bindingCache = 'aruka-push-device-v1';
const bindingPath = '/__aruka_push_binding__';

// Workbox's prompt sends this message after the user confirms the update.
// Keep the worker alive until activation has been requested.
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

async function currentBinding() {
  const stored = await (await caches.open(bindingCache)).match(bindingPath);
  return stored ? await stored.json() : null;
}

self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let message;
    try { message = event.data?.json(); } catch { return; }
    const binding = await currentBinding();
    if (!binding || message?.subscription !== binding.id ||
        !/^[0-9a-f-]{36}$/i.test(message?.delivery ?? '')) return;
    await self.registration.showNotification('Aruka', {
      body: 'Você tem uma nova notificação.',
      icon: '/pwa/icon-192.png',
      tag: 'aruka:' + message.delivery,
      data: { subscription: binding.id },
    });
  })());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const binding = await currentBinding();
    if (!binding || event.notification.data?.subscription !== binding.id) return;
    const destination = new URL('/dashboard?notificacoes=1', self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const window = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (window) {
      try {
        const navigated = await window.navigate(destination);
        if (navigated) { await navigated.focus(); return; }
      } catch { /* The client may have closed. */ }
    }
    await self.clients.openWindow(destination);
  })());
});
