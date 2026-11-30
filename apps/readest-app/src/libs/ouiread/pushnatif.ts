// The phone app's notifications, sent by the site's server straight to Google
// (Firebase Cloud Messaging, Android) and Apple (APNs, iPhone), with no paid
// service in between (owner, 30 Nov 2026: « sans passer par Expo »). WebCrypto
// only, so it runs on Cloudflare Workers.
//
// What the phone shows is shaped for expo-notifications, the library the app is
// built on: on Android a data message (title, message, body = JSON of the
// app's data, channelId), which the library turns into the notification; on
// iPhone an alert whose « body » key becomes the app's data. Either way the app
// reads { lien } when the reader taps (components/OuverturesNotifications.tsx).
//
// Secrets (Cloudflare Worker), set without ever showing them:
//   FCM_COMPTE   the Firebase project's service account, as its JSON file
//   APNS_P8      the APNs key (.p8), APNS_CLE_ID its Key ID; APPLE_TEAM_ID
import { base64url } from './webpush';
import type { Notification } from './notifications';

const enc = new TextEncoder();

export type Resultat = { ok: boolean; statut: number; expire: boolean; raison?: string };

/** The DER bytes of a PEM key (« -----BEGIN PRIVATE KEY----- » … PKCS#8). */
export const derDePem = (pem: string) => {
  const corps = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const binaire = atob(corps);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
};

const signerJwt = async (
  entete: Record<string, unknown>,
  charge: Record<string, unknown>,
  cle: CryptoKey,
  algo: AlgorithmIdentifier | EcdsaParams,
) => {
  const morceau = `${base64url(enc.encode(JSON.stringify(entete)))}.${base64url(enc.encode(JSON.stringify(charge)))}`;
  const signature = new Uint8Array(await crypto.subtle.sign(algo, cle, enc.encode(morceau)));
  return `${morceau}.${base64url(signature)}`;
};

// ── Android: Firebase Cloud Messaging (HTTP v1) ─────────────────────────────

export type CompteFcm = { project_id: string; client_email: string; private_key: string };

/** The service account from FCM_COMPTE, or null. */
export const lireCompteFcm = (texte: string | undefined): CompteFcm | null => {
  if (!texte) return null;
  try {
    const c = JSON.parse(texte) as Partial<CompteFcm>;
    if (
      typeof c.project_id === 'string' &&
      /^[a-z0-9-]{3,64}$/.test(c.project_id) &&
      typeof c.client_email === 'string' &&
      typeof c.private_key === 'string' &&
      c.private_key.includes('PRIVATE KEY')
    ) {
      return { project_id: c.project_id, client_email: c.client_email, private_key: c.private_key };
    }
  } catch {}
  return null;
};

const SCOPE_FCM = 'https://www.googleapis.com/auth/firebase.messaging';
const JETON_GOOGLE = 'https://oauth2.googleapis.com/token';
let accesFcm: { valeur: string; jusqua: number; compte: string } | null = null;

/** The service account's signed request for an hour of access (RFC 7523). */
export const assertionFcm = async (compte: CompteFcm, maintenant = Date.now()) => {
  const cle = await crypto.subtle.importKey(
    'pkcs8',
    derDePem(compte.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const iat = Math.floor(maintenant / 1000);
  return signerJwt(
    { alg: 'RS256', typ: 'JWT' },
    { iss: compte.client_email, scope: SCOPE_FCM, aud: JETON_GOOGLE, iat, exp: iat + 3600 },
    cle,
    { name: 'RSASSA-PKCS1-v1_5' },
  );
};

/** An access token for FCM, kept while it lasts. Null when Google refuses. */
export const accesFcmPour = async (compte: CompteFcm, maintenant = Date.now()) => {
  if (
    accesFcm &&
    accesFcm.compte === compte.client_email &&
    accesFcm.jusqua > maintenant + 60_000
  ) {
    return accesFcm.valeur;
  }
  const r = await fetch(JETON_GOOGLE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: await assertionFcm(compte, maintenant),
    }).toString(),
  }).catch(() => null);
  if (!r?.ok) return null;
  const d = (await r.json().catch(() => null)) as {
    access_token?: string;
    expires_in?: number;
  } | null;
  if (!d?.access_token) return null;
  accesFcm = {
    valeur: d.access_token,
    jusqua: maintenant + (d.expires_in ?? 3600) * 1000,
    compte: compte.client_email,
  };
  return d.access_token;
};

/** The message for one Android phone: data only, shown by the app's library. */
export const messageFcm = (jeton: string, n: Notification) => ({
  message: {
    token: jeton,
    data: {
      title: n.titre,
      message: n.corps,
      body: JSON.stringify({ lien: n.lien }),
      channelId: 'default',
    },
    android: { priority: 'HIGH', ttl: '86400s' },
  },
});

export const envoyerFcm = async (
  compte: CompteFcm,
  acces: string,
  jeton: string,
  n: Notification,
): Promise<Resultat> => {
  const r = await fetch(
    `https://fcm.googleapis.com/v1/projects/${compte.project_id}/messages:send`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${acces}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(messageFcm(jeton, n)),
    },
  ).catch(() => null);
  if (!r) return { ok: false, statut: 0, expire: false, raison: 'réseau' };
  if (r.ok) return { ok: true, statut: r.status, expire: false };
  const d = (await r.json().catch(() => null)) as {
    error?: { status?: string; message?: string; details?: { errorCode?: string }[] };
  } | null;
  const code = d?.error?.details?.find((x) => x.errorCode)?.errorCode ?? d?.error?.status;
  // UNREGISTERED: the app was removed or its token renewed. A token Google
  // never knew comes back as INVALID_ARGUMENT about the registration token.
  const expire =
    r.status === 404 ||
    code === 'UNREGISTERED' ||
    (code === 'INVALID_ARGUMENT' && /registration token/i.test(d?.error?.message ?? ''));
  return { ok: false, statut: r.status, expire, raison: code };
};

// ── iPhone: Apple Push Notification service ─────────────────────────────────

export type CleApns = { p8: string; cleId: string; equipe: string };

/** The app's bundle id: APNs only delivers to this app. */
export const SUJET_APNS = 'com.lisetlead.app';
const PRODUCTION = 'api.push.apple.com';
const SANDBOX = 'api.sandbox.push.apple.com';

export const lireCleApns = (
  p8: string | undefined,
  cleId: string | undefined,
  equipe: string | undefined,
): CleApns | null =>
  p8?.includes('PRIVATE KEY') &&
  cleId &&
  /^[A-Z0-9]{10}$/.test(cleId) &&
  equipe &&
  /^[A-Z0-9]{10}$/.test(equipe)
    ? { p8, cleId, equipe }
    : null;

let fournisseur: { valeur: string; fenetre: number; cleId: string } | null = null;

/**
 * The provider token (ES256). Apple refuses one renewed more than every 20
 * minutes and one older than an hour: « iat » is the start of the current
 * half-hour, so every copy of the worker signs the same moment.
 */
export const jetonApns = async (cle: CleApns, maintenant = Date.now()) => {
  const fenetre = Math.floor(maintenant / 1_800_000) * 1800;
  if (fournisseur && fournisseur.cleId === cle.cleId && fournisseur.fenetre === fenetre) {
    return fournisseur.valeur;
  }
  const k = await crypto.subtle.importKey(
    'pkcs8',
    derDePem(cle.p8),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const valeur = await signerJwt(
    { alg: 'ES256', kid: cle.cleId },
    { iss: cle.equipe, iat: fenetre },
    k,
    { name: 'ECDSA', hash: 'SHA-256' },
  );
  fournisseur = { valeur, fenetre, cleId: cle.cleId };
  return valeur;
};

/** What the iPhone shows; « body » is what the app gets as the notification's data. */
export const chargeApns = (n: Notification) => ({
  aps: { alert: { title: n.titre, body: n.corps }, sound: 'default' },
  body: { lien: n.lien },
});

const posterApns = async (hote: string, jwt: string, jeton: string, n: Notification) => {
  const r = await fetch(`https://${hote}/3/device/${jeton}`, {
    method: 'POST',
    headers: {
      authorization: `bearer ${jwt}`,
      'apns-topic': SUJET_APNS,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-expiration': String(Math.floor(Date.now() / 1000) + 86_400),
      'content-type': 'application/json',
    },
    body: JSON.stringify(chargeApns(n)),
  }).catch(() => null);
  if (!r) return { statut: 0, raison: 'réseau' };
  if (r.status === 200) return { statut: 200, raison: '' };
  const d = (await r.json().catch(() => null)) as { reason?: string } | null;
  return { statut: r.status, raison: d?.reason ?? '' };
};

/**
 * Sends to one iPhone. Store and TestFlight builds use Apple's production
 * service; a phone built for development answers BadDeviceToken there and is
 * tried once on the sandbox before it is given up.
 */
export const envoyerApns = async (
  cle: CleApns,
  jeton: string,
  n: Notification,
): Promise<Resultat> => {
  const jwt = await jetonApns(cle);
  let r = await posterApns(PRODUCTION, jwt, jeton, n);
  if (r.statut === 400 && r.raison === 'BadDeviceToken') {
    const essai = await posterApns(SANDBOX, jwt, jeton, n);
    if (essai.statut === 200 || essai.raison !== 'BadDeviceToken') r = essai;
  }
  if (r.statut === 200) return { ok: true, statut: 200, expire: false };
  const expire =
    r.statut === 410 || r.raison === 'BadDeviceToken' || r.raison === 'DeviceTokenNotForTopic';
  return { ok: false, statut: r.statut, expire, raison: r.raison };
};
