// Lis et Lead Plus bought in the phone apps (25 Nov 2026): asking Apple or Google
// about one purchase, and keeping public.store_subscriptions up to date. Used by
// /api/store/verify (the app sends the purchase it just received) and by the
// stores' server notifications (/api/apple/notifications,
// /api/google/notifications: renewals, refunds, revocations, expiries).
// The token hook turns a valid row into the « plus » plan (ouiread-boutiques.sql).
//
// Secrets (Cloudflare Worker): APPLE_IAP_ISSUER_ID, APPLE_IAP_KEY_ID,
// APPLE_IAP_PRIVATE_KEY (the .p8 text), GOOGLE_PLAY_SERVICE_ACCOUNT (JSON).
import { createSupabaseAdminClient } from '@/utils/supabase';

export const BUNDLE_ID = 'com.lisetlead.app';
export const APPLE_PRODUCTS = new Set(['lisetlead.plus.mensuel', 'lisetlead.plus.annuel']);
export const GOOGLE_SUBSCRIPTION = 'lisetlead_plus';

// ---------- Small JWT helpers (Web Crypto) ----------

const b64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes =
    typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data as ArrayBuffer);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const pemToDer = (pem: string) => {
  const body = pem
    .replace(/-----[^-]+-----/g, '')
    .replace(/\\n/g, '')
    .replace(/\s+/g, '');
  const bin = atob(body);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

const signJwt = async (
  header: Record<string, unknown>,
  payload: Record<string, unknown>,
  pem: string,
  alg: 'ES256' | 'RS256',
) => {
  const algo =
    alg === 'ES256'
      ? { import: { name: 'ECDSA', namedCurve: 'P-256' }, sign: { name: 'ECDSA', hash: 'SHA-256' } }
      : {
          import: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          sign: { name: 'RSASSA-PKCS1-v1_5' },
        };
  const key = await crypto.subtle.importKey('pkcs8', pemToDer(pem), algo.import, false, ['sign']);
  const input = `${b64url(JSON.stringify({ ...header, alg, typ: 'JWT' }))}.${b64url(JSON.stringify(payload))}`;
  const signature = await crypto.subtle.sign(algo.sign, key, new TextEncoder().encode(input));
  return `${input}.${b64url(signature)}`;
};

const decodeJwsPayload = (jws: string) => {
  const part = jws.split('.')[1] ?? '';
  return JSON.parse(
    atob(part.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (part.length % 4)) % 4)),
  );
};

// ---------- Reaching the stores ----------

/** A request to Apple or Google; a network failure becomes <STORE>_UNREACHABLE. */
const joindre = async (boutique: 'APPLE' | 'GOOGLE', requete: () => Promise<Response>) => {
  try {
    return await requete();
  } catch {
    throw new Error(`${boutique}_UNREACHABLE`);
  }
};

/**
 * The HTTP status /api/store/verify answers for a failed check (audit of 30 Nov
 * 2026): 503 when Apple or Google could not be reached or refused our own keys
 * (the purchase may be fine: the app tries again), 409 for a purchase of
 * another account, 402 only when the store says the purchase is not valid.
 */
export const statutDeLErreur = (code: string): number => {
  if (/NOT_CONFIGURED|UNREACHABLE|^GOOGLE_TOKEN_/.test(code)) return 503;
  if (/OTHER_ACCOUNT/.test(code)) return 409;
  const statuts = (code.match(/^(?:APPLE|GOOGLE)_(\d{3}(?:_\d{3})*)$/)?.[1] ?? '')
    .split('_')
    .filter(Boolean)
    .map(Number);
  // 5xx, 429: the store is down or busy. 401, 403: it refused our key.
  if (statuts.some((n) => n >= 500 || n === 429 || n === 401 || n === 403)) return 503;
  return 402;
};

// ---------- Apple: App Store Server API ----------

export type Verified = {
  originalId: string;
  productId: string;
  expiresAt: Date;
  active: boolean;
  environment?: string;
  // The Lis et Lead account the store tied the purchase to (Apple appAccountToken,
  // Google obfuscatedAccountId), when the app set one.
  owner?: string;
};

/** What the App Store answers about one of our purchases; null when it knows of none. */
const demanderApple = async <T>(chemin: string): Promise<T | null> => {
  const issuer = process.env['APPLE_IAP_ISSUER_ID'];
  const keyId = process.env['APPLE_IAP_KEY_ID'];
  const pem = process.env['APPLE_IAP_PRIVATE_KEY'];
  if (!issuer || !keyId || !pem) throw new Error('APPLE_NOT_CONFIGURED');
  const now = Math.floor(Date.now() / 1000);
  // A key that cannot sign is our configuration, not the buyer's purchase.
  const token = await signJwt(
    { kid: keyId },
    { iss: issuer, iat: now, exp: now + 600, aud: 'appstoreconnect-v1', bid: BUNDLE_ID },
    pem,
    'ES256',
  ).catch(() => {
    throw new Error('APPLE_NOT_CONFIGURED');
  });
  // Production first, then the sandbox (TestFlight, App Review). Until the app is
  // live on the App Store, production answers 401 to our key, not 404: measured on
  // 27 Nov 2026, same key accepted by the sandbox. Stopping at that 401 left every
  // TestFlight purchase unactivated (« nous n'avons pas pu l'activer »).
  const refus: number[] = [];
  for (const host of ['api.storekit.itunes.apple.com', 'api.storekit-sandbox.itunes.apple.com']) {
    const res = await joindre('APPLE', () =>
      fetch(`https://${host}/inApps/v1/${chemin}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    );
    if (res.ok) return (await res.json()) as T;
    refus.push(res.status);
  }
  if (refus.some((s) => s !== 404 && s !== 401)) throw new Error(`APPLE_${refus.join('_')}`);
  if (refus.every((s) => s === 401)) throw new Error('APPLE_401');
  return null;
};

export const verifyApple = async (transactionId: string): Promise<Verified> => {
  const body = await demanderApple<{ signedTransactionInfo?: string }>(
    `transactions/${encodeURIComponent(transactionId)}`,
  );
  if (!body?.signedTransactionInfo) throw new Error('APPLE_UNKNOWN_TRANSACTION');
  const t = decodeJwsPayload(body.signedTransactionInfo);
  if (t.bundleId !== BUNDLE_ID || !APPLE_PRODUCTS.has(t.productId))
    throw new Error('APPLE_WRONG_PRODUCT');
  const expiresAt = new Date(Number(t.expiresDate || 0));
  return {
    originalId: String(t.originalTransactionId || t.transactionId),
    productId: t.productId,
    expiresAt,
    active: !t.revocationDate && expiresAt.getTime() > Date.now(),
    environment: t.environment,
    owner: t.appAccountToken ? String(t.appAccountToken) : undefined,
  };
};

// ---------- Google: Play Developer API ----------

const googleAccessToken = async () => {
  const raw = process.env['GOOGLE_PLAY_SERVICE_ACCOUNT'];
  if (!raw) throw new Error('GOOGLE_NOT_CONFIGURED');
  let sa: { client_email: string; private_key: string };
  try {
    sa = JSON.parse(raw);
  } catch {
    throw new Error('GOOGLE_NOT_CONFIGURED');
  }
  const now = Math.floor(Date.now() / 1000);
  const assertion = await signJwt(
    {},
    {
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 600,
    },
    sa.private_key,
    'RS256',
  ).catch(() => {
    throw new Error('GOOGLE_NOT_CONFIGURED');
  });
  const res = await joindre('GOOGLE', () =>
    fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion,
      }),
    }),
  );
  if (!res.ok) throw new Error(`GOOGLE_TOKEN_${res.status}`);
  return ((await res.json()) as { access_token: string }).access_token;
};

const lireGoogle = async (purchaseToken: string) => {
  const access = await googleAccessToken();
  const res = await joindre('GOOGLE', () =>
    fetch(
      `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${BUNDLE_ID}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`,
      { headers: { Authorization: `Bearer ${access}` } },
    ),
  );
  if (!res.ok) throw new Error(`GOOGLE_${res.status}`);
  const s = (await res.json()) as {
    subscriptionState?: string;
    lineItems?: {
      productId: string;
      expiryTime: string;
      offerPhase?: { freeTrial?: unknown };
    }[];
    externalAccountIdentifiers?: { obfuscatedExternalAccountId?: string };
    testPurchase?: unknown;
  };
  const item = s.lineItems?.find((l) => l.productId === GOOGLE_SUBSCRIPTION);
  if (!item) throw new Error('GOOGLE_WRONG_PRODUCT');
  return { s, item };
};

export const verifyGoogle = async (purchaseToken: string): Promise<Verified> => {
  const { s, item } = await lireGoogle(purchaseToken);
  const owner = s.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  const expiresAt = new Date(item.expiryTime);
  const valid = [
    'SUBSCRIPTION_STATE_ACTIVE',
    'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
    'SUBSCRIPTION_STATE_CANCELED',
  ];
  return {
    originalId: purchaseToken,
    productId: item.productId,
    expiresAt,
    active: valid.includes(s.subscriptionState ?? '') && expiresAt.getTime() > Date.now(),
    environment: s.testPurchase ? 'test' : 'production',
    owner: owner || undefined,
  };
};

// ---------- Free trials ----------

/** Until when, and whether the reader stopped it. */
export interface EssaiBoutique {
  fin: Date;
  arrete: boolean;
}

/**
 * The free trial a purchase of store_subscriptions is in, as its own store tells it;
 * null when it is in none (23 Dec 2026). Our table cannot say: its dates are those of
 * our checks, not of the purchase.
 */
export const essaiEnBoutique = async (
  platform: 'ios' | 'android',
  originalId: string,
): Promise<EssaiBoutique | null> => {
  if (platform === 'android') {
    const { s, item } = await lireGoogle(originalId);
    return item.offerPhase?.freeTrial
      ? {
          fin: new Date(item.expiryTime),
          arrete: s.subscriptionState === 'SUBSCRIPTION_STATE_CANCELED',
        }
      : null;
  }
  // The purchase itself is its first period: the latest one is asked for.
  const r = await demanderApple<{
    data?: {
      lastTransactions?: {
        originalTransactionId: string;
        signedTransactionInfo?: string;
        signedRenewalInfo?: string;
      }[];
    }[];
  }>(`subscriptions/${encodeURIComponent(originalId)}`);
  const derniere = r?.data
    ?.flatMap((g) => g.lastTransactions ?? [])
    .find((l) => l.originalTransactionId === originalId);
  if (!derniere?.signedTransactionInfo) return null;
  const t = decodeJwsPayload(derniere.signedTransactionInfo);
  if (t.offerDiscountType !== 'FREE_TRIAL') return null;
  const suite = derniere.signedRenewalInfo ? decodeJwsPayload(derniere.signedRenewalInfo) : null;
  return { fin: new Date(Number(t.expiresDate)), arrete: suite?.autoRenewStatus === 0 };
};

// ---------- The stores' server notifications ----------

export type StatutBoutique = 'active' | 'expired' | 'revoked';

export type LigneBoutique = { id: number; user_id: string; checked_at: string | null };

/** The store_subscriptions row of a purchase (Apple: original transaction id; Google: purchase token). */
export const ligneBoutique = async (
  platform: 'ios' | 'android',
  originalId: string,
): Promise<LigneBoutique | null> => {
  const { data, error } = await createSupabaseAdminClient()
    .from('store_subscriptions')
    .select('id, user_id, checked_at')
    .eq('platform', platform)
    .eq('original_id', originalId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as LigneBoutique | null) ?? null;
};

/** A notification sent before the row's last check: older news, to be ignored. */
export const notificationPerimee = (ligne: LigneBoutique, quand: Date) =>
  !!ligne.checked_at && Date.parse(ligne.checked_at) > quand.getTime();

/**
 * Writes what a store notification says about a purchase: a renewal moves
 * expires_at, a refund, revocation or expiry ends Plus. `quand` is when the
 * store said it; a notification older than the row's last check (a retry, or
 * /api/store/verify asked the store since) changes nothing: false.
 */
export const majLigneBoutique = async (
  ligne: LigneBoutique,
  maj: { status: StatutBoutique; expiresAt?: Date | null; quand: Date },
): Promise<boolean> => {
  if (notificationPerimee(ligne, maj.quand)) return false;
  const champs: Record<string, string> = {
    status: maj.status,
    checked_at: maj.quand.toISOString(),
  };
  if (maj.expiresAt && Number.isFinite(maj.expiresAt.getTime())) {
    champs['expires_at'] = maj.expiresAt.toISOString();
  }
  const { error } = await createSupabaseAdminClient()
    .from('store_subscriptions')
    .update(champs)
    .eq('id', ligne.id);
  if (error) throw new Error(error.message);
  return true;
};
