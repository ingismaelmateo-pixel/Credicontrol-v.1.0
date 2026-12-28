/* Firebase Cloud Messaging & Web Push Service Worker for CrediControl.
 * Pure standard Service Worker Push API handler so it runs cleanly offline
 * without external CDN dependencies. Handles Android, Web, and iOS 16.4+ PWA push.
 */
self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { notification: { title: 'CrediControl', body: event.data.text() } };
    }
  }

  const notif = payload.notification || payload.data || {};
  const title = notif.title || 'CrediControl — Alerta financiera';
  const body = notif.body || 'Revisa tu centro de notificaciones para más detalles.';
  const actionRoute = (payload.data && payload.data.actionRoute) || '/notificaciones';
  const tag = (payload.data && payload.data.dedupeKey) || 'credicontrol-alert';

  const options = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag,
    renotify: false,
    data: {
      url: actionRoute,
      dedupeKey: tag,
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/notificaciones';
  const safePath = rawUrl.startsWith('/') ? rawUrl : '/notificaciones';
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client && client.url.startsWith(self.location.origin)) {
          if ('navigate' in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
