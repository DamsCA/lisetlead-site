// Web Push sent from the Cloudflare Worker with WebCrypto alone (no Node crypto,
// no library): the message is encrypted for the reader's browser (RFC 8291,
// « aes128gcm » of RFC 8188) and signed with the site's VAPID key (RFC 8292).
// The key pair lives in the secret VAPID_JWK, a P-256 JWK holding x, y and d,
// which the owner sets himself (scripts/cle-notifications.mjs). Its public half
// is derived here and handed to browsers by api/notifications/cle.

const encodeur = new TextEncoder();

type Octets = Uint8Array<ArrayBuffer>;

export const base64url = (octets: Uint8Array) => {
  let binaire = '';
  for (const o of octets) binaire += String.fromCharCode(o);
  return btoa(binaire).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

export const depuisBase64url = (texte: string): Octets => {
  const b64 = texte.replace(/-/g, '+').replace(/_/g, '/');
  const binaire = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
};

const coller = (...morceaux: Uint8Array[]): Octets => {
  const tout = new Uint8Array(morceaux.reduce((n, m) => n + m.length, 0));
  let i = 0;
  for (const m of morceaux) {
    tout.set(m, i);
    i += m.length;
  }
  return tout;
};

/** The VAPID key pair from the secret, or null when it is missing or malformed. */
export const lireJwk = (texte: string | undefined | null): JsonWebKey | null => {
  if (!texte) return null;
  try {
    const jwk = JSON.parse(texte) as JsonWebKey;
    if (jwk.kty !== 'EC' || jwk.crv !== 'P-256') return null;
    if (typeof jwk.x !== 'string' || typeof jwk.y !== 'string' || typeof jwk.d !== 'string') {
      return null;
    }
    return { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, d: jwk.d };
  } catch {
    return null;
  }
};

/** The public key browsers subscribe with: the uncompressed P-256 point, base64url. */
export const clePublique = (jwk: JsonWebKey) =>
  base64url(coller(new Uint8Array([4]), depuisBase64url(jwk.x!), depuisBase64url(jwk.y!)));

/** The push services of Chrome, Firefox, Safari and Edge: the only hosts we post to. */
const HOTE_PUSH =
  /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;

export const adresseValide = (endpoint: unknown): endpoint is string => {
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return false;
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && HOTE_PUSH.test(url.hostname);
  } catch {
    return false;
  }
};

export type AbonnementWeb = { endpoint: string; p256dh: string; auth: string };

const hkdf = async (sel: Uint8Array, secret: Uint8Array, info: Uint8Array, longueur: number) => {
  const cle = await crypto.subtle.importKey('raw', coller(secret), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: coller(sel), info: coller(info) },
    cle,
    longueur * 8,
  );
  return new Uint8Array(bits);
};

const TAILLE_ENREGISTREMENT = 4096;

/**
 * The encrypted body for one browser (RFC 8291 §3.4): salt, record size, the
 * server's one-time public key, then the AES-GCM text. `essai` fixes the salt and
 * the one-time key, for the RFC's own test vector only.
 */
export const chiffrer = async (
  abonnement: Pick<AbonnementWeb, 'p256dh' | 'auth'>,
  texte: string,
  essai?: { sel: Uint8Array; paire: CryptoKeyPair },
): Promise<Octets> => {
  const publiqueLecteur = depuisBase64url(abonnement.p256dh);
  const secretAuth = depuisBase64url(abonnement.auth);
  const paire =
    essai?.paire ??
    ((await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
      'deriveBits',
    ])) as CryptoKeyPair);
  const publiqueServeur = new Uint8Array(await crypto.subtle.exportKey('raw', paire.publicKey));
  const cleLecteur = await crypto.subtle.importKey(
    'raw',
    publiqueLecteur,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const partage = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: cleLecteur } as EcdhKeyDeriveParams,
      paire.privateKey,
      256,
    ),
  );
  const ikm = await hkdf(
    secretAuth,
    partage,
    coller(encodeur.encode('WebPush: info\0'), publiqueLecteur, publiqueServeur),
    32,
  );
  const sel = essai?.sel ?? crypto.getRandomValues(new Uint8Array(16));
  const cleContenu = await hkdf(sel, ikm, encodeur.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(sel, ikm, encodeur.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cleContenu, 'AES-GCM', false, ['encrypt']);
  // One record, the last one: the text, then the 0x02 delimiter.
  const clair = coller(encodeur.encode(texte), new Uint8Array([2]));
  const chiffre = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, clair),
  );
  const entete = new Uint8Array(16 + 4 + 1);
  entete.set(sel, 0);
  new DataView(entete.buffer).setUint32(16, TAILLE_ENREGISTREMENT);
  entete[20] = publiqueServeur.length;
  return coller(entete, publiqueServeur, chiffre);
};

/** The VAPID token (a JWT signed ES256) for one push service. */
export const jetonVapid = async (
  jwk: JsonWebKey,
  audience: string,
  sujet: string,
  expiration = Math.floor(Date.now() / 1000) + 12 * 3600,
) => {
  const entete = base64url(encodeur.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const corps = base64url(
    encodeur.encode(JSON.stringify({ aud: audience, exp: expiration, sub: sujet })),
  );
  const cle = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  // WebCrypto signs ECDSA as r || s, 64 bytes: the JWT form already.
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: 'ECDSA', hash: 'SHA-256' },
      cle,
      encodeur.encode(`${entete}.${corps}`),
    ),
  );
  return `${entete}.${corps}.${base64url(signature)}`;
};

export type ResultatPush = { ok: boolean; statut: number; expire: boolean };

/**
 * Sends one message to one browser. `expire` says the subscription is gone (the
 * reader unsubscribed or cleared the site): its row is then deleted.
 */
export const envoyerWebPush = async (
  abonnement: AbonnementWeb,
  charge: string,
  jwk: JsonWebKey,
  { sujet, ttl = 24 * 3600 }: { sujet: string; ttl?: number },
): Promise<ResultatPush> => {
  if (!adresseValide(abonnement.endpoint)) return { ok: false, statut: 0, expire: true };
  const corps = await chiffrer(abonnement, charge);
  const jeton = await jetonVapid(jwk, new URL(abonnement.endpoint).origin, sujet);
  const r = await fetch(abonnement.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jeton}, k=${clePublique(jwk)}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(ttl),
      Urgency: 'normal',
    },
    body: corps,
  }).catch(() => null);
  if (!r) return { ok: false, statut: 0, expire: false };
  return { ok: r.ok, statut: r.status, expire: r.status === 404 || r.status === 410 };
};
