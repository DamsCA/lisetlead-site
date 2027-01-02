import { isTauriAppPlatform, ourApiUrl } from '@/services/environment';
import { getAccessToken, getUserID } from '@/utils/access';
import { etatRappelQuotidien } from '@/utils/rappelAppli';
import { pushToken, takePushLink } from '@/utils/rappelNatif';

// The notifications we send ourselves to the phone apps (owner's yes, 2 Jan 2027),
// next to the reminder the phone keeps (utils/rappelAppli.ts). The reader who takes
// the reminder gives this phone's address, from Google or Apple, to the server
// (api/notifications/abonnement); it is withdrawn when they turn it off or sign out.
// Nothing here does anything on the site, nor in an app from before this.

const CLE = 'lel-push-appli';
/** Said again now and then: the server keeps the devices seen last. */
const REDIRE_MS = 7 * 86_400_000;

type Donnee = { jeton: string; compte: string; le: number };

const lire = (): Donnee | null => {
  try {
    return JSON.parse(localStorage.getItem(CLE) || 'null') as Donnee | null;
  } catch {
    return null;
  }
};

const appeler = async (methode: 'POST' | 'DELETE', corps: unknown, acces: string) => {
  const r = await fetch(ourApiUrl('/api/notifications/abonnement'), {
    method: methode,
    headers: { Authorization: `Bearer ${acces}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(corps),
  }).catch(() => null);
  return !!r?.ok;
};

/** The server no longer sends anything to this phone. `acces`: the session about to end. */
export const retirerPush = async (acces: string | null) => {
  const donnee = lire();
  if (!donnee || !acces || !isTauriAppPlatform()) return;
  if (await appeler('DELETE', { adresse: donnee.jeton }, acces)) localStorage.removeItem(CLE);
};

let enCours: Promise<void> | null = null;

const suivre = async () => {
  const acces = await getAccessToken().catch(() => null);
  const compte = acces && (await getUserID().catch(() => null));
  if (!acces || !compte) return;
  if ((await etatRappelQuotidien()) !== 'actives') return retirerPush(acces);
  const { type, token } = await pushToken();
  if (!token) return;
  const avant = lire();
  const connu = avant?.jeton === token && avant.compte === compte;
  if (connu && Date.now() - avant.le < REDIRE_MS) return;
  if (await appeler('POST', { type, jeton: token }, acces)) {
    localStorage.setItem(CLE, JSON.stringify({ jeton: token, compte, le: Date.now() }));
  }
};

/** The app was opened, or the reader changed something: the server knows what it should. */
export const suivrePush = (): Promise<void> => {
  if (!isTauriAppPlatform()) return Promise.resolve();
  enCours ??= suivre()
    .catch(() => {}) // An app from before these, or no storage.
    .finally(() => {
      enCours = null;
    });
  return enCours;
};

/** The page the notification that was just tapped leads to. Said once. */
export const lienDuPush = async (): Promise<string | null> => {
  try {
    const { link } = await takePushLink();
    // A page of ours, as the server lets through (libs/ouiread/notifications.ts).
    return /^\/(?!\/)[\w\-./?=&%#]*$/.test(link) ? link : null;
  } catch {
    return null;
  }
};
