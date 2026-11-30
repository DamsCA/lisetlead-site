import type { PrecacheEntry, SerwistGlobalConfig } from 'serwist';
import { NetworkFirst, CacheFirst, ExpirationPlugin, Serwist } from 'serwist';

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  disableDevLogs: true,
  fallbacks: {
    entries: [
      {
        url: '/offline',
        matcher({ request }) {
          return request.destination === 'document';
        },
      },
    ],
  },
  runtimeCaching: [
    {
      matcher: ({ url, request }) => {
        const clientRoutes = ['/library', '/reader'];
        const isClientRoute = clientRoutes.some((route) => url.pathname.startsWith(route));
        return isClientRoute && request.mode === 'navigate';
      },
      handler: new NetworkFirst({
        cacheName: 'client-pages',
        networkTimeoutSeconds: 3,
        matchOptions: {
          ignoreSearch: true,
        },
        plugins: [
          new ExpirationPlugin({
            maxEntries: 128,
            maxAgeSeconds: 365 * 24 * 60 * 60,
          }),
          {
            cacheKeyWillBeUsed: async ({ request }) => {
              const url = new URL(request.url);
              const basePath = url.pathname.split('/')[1];
              const cacheKey = `${url.origin}/${basePath}`;
              return cacheKey;
            },
          },
        ],
      }),
    },
    // Fonts: CacheFirst strategy for maximum performance
    {
      matcher: ({ url, request }) => {
        // Match font files by extension
        const isFontFile = /\.(woff2?|ttf|otf|eot|svg)(\?.*)?$/i.test(url.pathname);
        // Match font requests by destination
        const isFontRequest = request.destination === 'font';
        // Match Google Fonts CSS and font CDNs
        const isFontCDN =
          url.hostname === 'fonts.googleapis.com' ||
          url.hostname === 'fonts.gstatic.com' ||
          url.hostname === 'cdn.jsdelivr.net' ||
          url.hostname === 'cdnjs.cloudflare.com' ||
          url.hostname === 'ik.imagekit.io' ||
          url.hostname === 'db.onlinewebfonts.com';

        return isFontFile || isFontRequest || isFontCDN;
      },
      handler: new CacheFirst({
        cacheName: 'fonts-cache',
        plugins: [
          new ExpirationPlugin({
            maxEntries: 200, // More entries for various font files
            maxAgeSeconds: 365 * 24 * 60 * 60 * 2, // 2 years - fonts rarely change
            purgeOnQuotaError: true, // Automatically purge if storage quota exceeded
          }),
        ],
      }),
    },
    // Other external resources
    {
      matcher: ({ url }) => {
        if (url.pathname.startsWith('/api/')) {
          return false;
        }
        return /^https?.*/.test(url.href);
      },
      handler: new NetworkFirst({
        cacheName: 'offline-cache',
        networkTimeoutSeconds: 3,
        plugins: [
          new ExpirationPlugin({
            maxEntries: 512,
            maxAgeSeconds: 365 * 24 * 60 * 60,
          }),
        ],
      }),
    },
  ],
});

serwist.addEventListeners();

// Lis et Lead's notifications (libs/ouiread/notifications.ts): the server sends
// { titre, corps, lien }, encrypted for this browser (api/notifications/envoyer).
type Notif = { titre: string; corps: string; lien: string };

self.addEventListener('push', (event) => {
  let n: Notif = { titre: 'Lis et Lead', corps: '', lien: '/library' };
  try {
    n = { ...n, ...(event.data?.json() as Partial<Notif>) };
  } catch {
    // An unreadable message still shows the app's name.
  }
  event.waitUntil(
    self.registration.showNotification(n.titre, {
      body: n.corps,
      icon: '/icon-192.png?v=3',
      badge: '/badge-96.png',
      lang: 'fr',
      tag: 'lis-et-lead',
      data: { lien: n.lien },
    }),
  );
});

// A tap opens the page the notification speaks of, in the reader's open tab if
// there is one, and counts the opening on /stats.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const voulu = (event.notification.data as { lien?: string } | null)?.lien ?? '/library';
  let adresse = new URL('/library', self.location.origin);
  try {
    const lien = new URL(voulu, self.location.origin);
    if (lien.origin === self.location.origin) adresse = lien;
  } catch {
    // Keep the library.
  }
  const compter = fetch('/api/stats/evenement', {
    method: 'POST',
    body: JSON.stringify({ e: 'notif_ouverte', p: adresse.pathname }),
    keepalive: true,
  }).catch(() => undefined);
  const ouvrir = (async () => {
    const fenetres = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const fenetre of fenetres) {
      if (new URL(fenetre.url).origin !== self.location.origin) continue;
      try {
        const arrivee = await fenetre.navigate(adresse.href);
        await (arrivee ?? fenetre).focus();
        return;
      } catch {
        // A tab this worker does not control: open a new one instead.
      }
    }
    await self.clients.openWindow(adresse.href);
  })();
  event.waitUntil(Promise.all([compter, ouvrir]));
});
