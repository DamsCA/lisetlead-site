import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JETON_APNS, JETON_FCM, lireNotification } from '@/libs/ouiread/notifications';

vi.mock('@/services/environment', () => ({
  isWebAppPlatform: () => true,
  isTauriAppPlatform: () => false,
  ourApiUrl: (chemin: string) => chemin,
}));
let jeton: string | null = 'jeton';
vi.mock('@/utils/access', () => ({ getAccessToken: async () => jeton }));
// What the server says about this browser's subscription (api/notifications/etat).
let actifSurLeServeur = true;

const { etatNotifications } = await import('@/utils/notifications');

const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const TIKTOK = `${ANDROID} musical_ly_2023 BytedanceWebview/d8a21c6`;

const regler = (ua: string, permission: NotificationPermission, standalone = false) => {
  vi.stubGlobal('navigator', {
    userAgent: ua,
    maxTouchPoints: 5,
    serviceWorker: {
      ready: Promise.resolve({
        pushManager: { getSubscription: async () => ({ endpoint: 'https://push.example/1' }) },
      }),
    },
  });
  vi.stubGlobal('Notification', { permission });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('/api/notifications/etat')
        ? new Response(JSON.stringify({ actif: actifSurLeServeur }), { status: 200 })
        : new Response(JSON.stringify({ cle: 'BCle' }), { status: 200 }),
    ),
  );
  window.matchMedia = ((q: string) => ({
    matches: standalone && q.includes('standalone'),
  })) as never;
};

describe('reminders: what may be sent', () => {
  it('keeps a notification short and on our own site', () => {
    expect(lireNotification({ titre: 'Défi', corps: 'Vos 15 minutes ?', lien: '/defi' })).toEqual({
      titre: 'Défi',
      corps: 'Vos 15 minutes ?',
      lien: '/defi',
    });
    expect(lireNotification({ titre: 'Défi', corps: 'x' })?.lien).toBe('/library');
    expect(lireNotification({ titre: '', corps: 'x', lien: '/' })).toBeNull();
    expect(lireNotification({ titre: 'a'.repeat(61), corps: 'x', lien: '/' })).toBeNull();
    expect(lireNotification({ titre: 'a', corps: 'x'.repeat(181), lien: '/' })).toBeNull();
    expect(lireNotification({ titre: 'a', corps: 'x', lien: 'https://evil.com' })).toBeNull();
    expect(lireNotification({ titre: 'a', corps: 'x', lien: '//evil.com/x' })).toBeNull();
    expect(lireNotification(null)).toBeNull();
  });

  it('takes the phone app’s Google and Apple tokens only', () => {
    const fcm = `dXk3abc_-12:APA91b${'Hx7_-9'.repeat(25)}`;
    expect(JETON_FCM.test(fcm)).toBe(true);
    expect(JETON_FCM.test('https://fcm.googleapis.com/x')).toBe(false);
    expect(JETON_FCM.test('court')).toBe(false);
    expect(JETON_APNS.test('a1'.repeat(32))).toBe(true);
    expect(JETON_APNS.test('A1'.repeat(40))).toBe(true);
    expect(JETON_APNS.test('a1'.repeat(16))).toBe(false);
    expect(JETON_APNS.test(`${'a1'.repeat(32)}/../x`)).toBe(false);
  });
});

describe('reminders: where they are offered', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it('offers them in Chrome on Android', async () => {
    regler(ANDROID, 'default');
    expect(await etatNotifications()).toBe('a_proposer');
  });

  it('offers nothing inside TikTok’s browser', async () => {
    regler(TIKTOK, 'default');
    expect(await etatNotifications()).toBe('indisponible');
  });

  it('sends the iPhone in Safari to the app, but offers them from the home screen', async () => {
    regler(IPHONE, 'default');
    expect(await etatNotifications()).toBe('appli');
    regler(IPHONE, 'default', true);
    expect(await etatNotifications()).toBe('a_proposer');
  });

  it('knows a reader who said no, and one already subscribed', async () => {
    regler(ANDROID, 'denied');
    expect(await etatNotifications()).toBe('bloquees');
    actifSurLeServeur = true;
    regler(ANDROID, 'granted');
    expect(await etatNotifications()).toBe('actives');
  });

  it('says « actives » only when the server confirms it for this account', async () => {
    // The browser still has its subscription, but the server dropped it or gave
    // it to another account: offered again, not shown as on.
    actifSurLeServeur = false;
    regler(ANDROID, 'granted');
    expect(await etatNotifications()).toBe('a_proposer');
    // No account: nothing can confirm it.
    actifSurLeServeur = true;
    jeton = null;
    regler(ANDROID, 'granted');
    expect(await etatNotifications()).toBe('a_proposer');
    jeton = 'jeton';
  });

  it('offers nothing while the site has no key', async () => {
    vi.resetModules();
    const { etatNotifications: etatSansCle } = await import('@/utils/notifications');
    regler(ANDROID, 'default');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"error":"VAPID_JWK manquante"}', { status: 503 })),
    );
    expect(await etatSansCle()).toBe('indisponible');
  });
});
