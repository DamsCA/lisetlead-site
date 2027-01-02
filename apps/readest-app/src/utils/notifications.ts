import { getAccessToken } from '@/utils/access';
import { appliHote } from '@/utils/appliHote';
import { isTauriAppPlatform, isWebAppPlatform, ourApiUrl } from '@/services/environment';
import { suivrePush } from '@/utils/pushAppli';
import { activerRappel, couperRappel, etatRappelQuotidien } from '@/utils/rappelAppli';

// The site's side of the notifications (libs/ouiread/notifications.ts). Where a
// browser can receive them: Chrome on Android, computers, and the iPhone only
// once the site is on the home screen (iOS 16.4 and later). Never inside
// TikTok, Instagram or Facebook. On an iPhone in Safari, the reader is shown the
// App Store app instead.
// In the phone apps built from the site, the phone itself keeps the reminder
// (utils/rappelAppli.ts), and takes those we send (utils/pushAppli.ts); the same
// screens offer them.

export type EtatNotifications =
  | 'indisponible' // nothing to offer here
  | 'appli' // iPhone or iPad in Safari: the phone app does it
  | 'bloquees' // the reader said no in the browser's (or the phone's) own window
  | 'actives'
  | 'a_proposer';

export const APP_STORE = 'https://apps.apple.com/app/lis-et-lead/id6839031055';

/** The reader read at least one minute that counted (set by reader/components/DefiLecture). */
export const CLE_A_LU = 'lel-a-lu';

const appleMobile = () =>
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const surEcranAccueil = () =>
  window.matchMedia?.('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const pushPossible = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** The service worker, or null when none answers (as in development). */
const travailleur = async () => {
  if (!('serviceWorker' in navigator)) return null;
  const pret = navigator.serviceWorker.ready;
  const delai = new Promise<null>((ok) => setTimeout(() => ok(null), 5000));
  return Promise.race([pret, delai]);
};

// The site's public key (api/notifications/cle). Without it nothing is offered:
// removing the secret on the server stops every offer at once.
let cleSite: Promise<string | null> | null = null;
const cleDuSite = () => {
  cleSite ??= fetch(ourApiUrl('/api/notifications/cle'))
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => (d as { cle?: string } | null)?.cle ?? null)
    .catch(() => null)
    .then((cle) => {
      if (!cle) cleSite = null;
      return cle;
    });
  return cleSite;
};

const abonnementActuel = async () => {
  const sw = await travailleur();
  return sw ? sw.pushManager.getSubscription() : null;
};

/**
 * Whether the server sends the reminders to this browser for the account signed
 * in now (api/notifications/etat). Null when it cannot tell (no account, no
 * answer).
 */
const confirmeParLeServeur = async (adresse: string): Promise<boolean | null> => {
  const jeton = await getAccessToken().catch(() => null);
  if (!jeton) return null;
  const r = await fetch(ourApiUrl('/api/notifications/etat'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ adresse }),
  }).catch(() => null);
  if (!r?.ok) return null;
  const d = (await r.json().catch(() => null)) as { actif?: boolean } | null;
  return typeof d?.actif === 'boolean' ? d.actif : null;
};

export const etatNotifications = async (): Promise<EtatNotifications> => {
  if (isTauriAppPlatform()) return etatRappelQuotidien();
  if (typeof window === 'undefined' || !isWebAppPlatform() || appliHote()) return 'indisponible';
  if (appleMobile() && !surEcranAccueil()) return 'appli';
  if (!pushPossible()) return 'indisponible';
  if (Notification.permission === 'denied') return 'bloquees';
  // « actives » only when the server confirms it sends here for this account
  // (audit of 30 Nov 2026): the browser's own subscription is not enough.
  const abonnement = Notification.permission === 'granted' ? await abonnementActuel() : null;
  if (abonnement && (await confirmeParLeServeur(abonnement.endpoint))) return 'actives';
  return (await cleDuSite()) ? 'a_proposer' : 'indisponible';
};

const appeler = async (methode: 'POST' | 'DELETE', corps: unknown, jetonDonne?: string) => {
  const jeton = jetonDonne ?? (await getAccessToken());
  if (!jeton) return false;
  const r = await fetch(ourApiUrl('/api/notifications/abonnement'), {
    method: methode,
    headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  }).catch(() => null);
  return !!r?.ok;
};

/**
 * Asks the browser, then subscribes this device. Call it straight from a tap:
 * Safari only shows its window when nothing was awaited before.
 */
export const activerNotifications = async (): Promise<'actives' | 'refusees' | 'erreur'> => {
  if (isTauriAppPlatform()) {
    const resultat = await activerRappel(true);
    void suivrePush();
    return resultat;
  }
  if (!pushPossible()) return 'erreur';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'refusees';
  try {
    const sw = await travailleur();
    if (!sw) return 'erreur';
    const cle = await cleDuSite();
    if (!cle) return 'erreur';
    const abonnement =
      (await sw.pushManager.getSubscription()) ??
      (await sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle }));
    return (await appeler('POST', { type: 'web', abonnement: abonnement.toJSON() }))
      ? 'actives'
      : 'erreur';
  } catch {
    return 'erreur';
  }
};

// The account this page already sent the subscription for (Supabase also says
// SIGNED_IN when a tab comes back to the front).
let renvoyePour: string | null = null;

/**
 * After a sign-in (context/AuthContext): a browser that already takes the
 * reminders sends its subscription again, so they follow the account signed in
 * now. Does nothing where the reader never said yes.
 */
export const renvoyerAbonnement = async (jeton: string, compte: string) => {
  if (renvoyePour === compte) return false;
  renvoyePour = compte;
  try {
    if (typeof window === 'undefined' || !isWebAppPlatform() || appliHote()) return false;
    if (!pushPossible() || Notification.permission !== 'granted') return false;
    const abonnement = await abonnementActuel();
    if (!abonnement) return false;
    return await appeler('POST', { type: 'web', abonnement: abonnement.toJSON() }, jeton);
  } catch {
    return false;
  }
};

/** Stops them on this device: the browser forgets the subscription, and so does the server. */
export const couperNotifications = async () => {
  if (isTauriAppPlatform()) {
    const coupe = await couperRappel();
    await suivrePush();
    return coupe;
  }
  try {
    const abonnement = await abonnementActuel();
    if (!abonnement) return true;
    // The secret auth key proves this browser holds the subscription, whatever
    // account it was given to.
    const ok = await appeler('DELETE', {
      adresse: abonnement.endpoint,
      auth: abonnement.toJSON().keys?.['auth'],
    });
    await abonnement.unsubscribe().catch(() => false);
    return ok;
  } catch {
    return false;
  }
};

export const aLu = () => {
  try {
    return localStorage.getItem(CLE_A_LU) === '1';
  } catch {
    return false;
  }
};
