// Lis et Lead Plus bought in the phone apps (25 Nov 2026). The app sends the
// purchase it just received; we ask Apple or Google whether it is real and
// still valid (libs/payment/iap/boutique.ts), then record it in
// public.store_subscriptions. The token hook turns a valid one into the
// « plus » plan (ouiread-boutiques.sql).
import { createSupabaseAdminClient } from '@/utils/supabase';
import { validateUserAndToken } from '@/utils/access';
import { PRODUIT_GAGNE } from '@/libs/ouiread/moisGagne';
import { giveBooksToNewAccount } from '@/libs/ouiread/welcomeGift';
import { enArrierePlan } from '@/libs/ouiread/arrierePlan';
import {
  essaiEnBoutique,
  statutDeLErreur,
  verifyApple,
  verifyGoogle,
  type Verified,
} from '@/libs/payment/iap/boutique';

export const dynamic = 'force-dynamic';

const json = (status: number, body: unknown) => Response.json(body, { status });

// ---------- Routes ----------

const JOUR_MS = 86_400_000;
/** Longer than any free trial, and shorter than any paid period. */
const ESSAI_AU_PLUS_MS = 28 * JOUR_MS;

/**
 * The free trial this account is in, whichever phone it was taken with: its store,
 * its end, and whether it was stopped. The app tells the reader when it ends. Read
 * only: what a phone's store has may be somebody else's, and is never moved here.
 */
export async function GET(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json(401, { error: 'NOT_AUTHENTICATED' });
  // A subscriber who came in through the guided month may never have opened the library,
  // where the welcome books are given (1 Jan 2027).
  enArrierePlan(giveBooksToNewAccount(user.id));
  const { data, error } = await createSupabaseAdminClient()
    .from('store_subscriptions')
    .select('platform, original_id, expires_at')
    .eq('user_id', user.id)
    .eq('status', 'active')
    // Won at the reading challenge: no store knows it.
    .neq('product_id', PRODUIT_GAGNE)
    .gt('expires_at', new Date().toISOString());
  if (error) {
    console.error('store_subscriptions read', error);
    return json(503, { error: 'read failed' });
  }
  for (const l of data ?? []) {
    // What goes on for longer than that is paid. Not by the day it was recorded: an
    // iPhone keeps the first purchase's number, and a trial may come years after it.
    if (Date.parse(l.expires_at) - Date.now() > ESSAI_AU_PLUS_MS) continue;
    try {
      const essai = await essaiEnBoutique(l.platform, l.original_id);
      if (!essai) continue;
      return json(200, {
        essai: { boutique: l.platform, fin: essai.fin.toISOString(), arrete: essai.arrete },
      });
    } catch (e) {
      const code = String((e as Error)?.message || e);
      console.error('store trial read failed', l.platform, code);
      // Out of reach: the app asks again. Unknown to the store: no trial.
      if (statutDeLErreur(code) === 503) return json(503, { error: code });
    }
  }
  return json(200, { essai: null });
}

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json(401, { error: 'NOT_AUTHENTICATED' });

  let body: {
    platform?: string;
    productId?: string;
    purchaseToken?: string;
    transactionId?: string;
    /**
     * The app came across this purchase in the phone's store: nobody has just paid
     * for it, nor asked for it (« Restaurer mes achats »).
     */
    keepOwner?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return json(400, { error: 'invalid json' });
  }
  const platform = body.platform === 'ios' || body.platform === 'android' ? body.platform : null;
  if (!platform) return json(400, { error: 'platform required' });

  let v: Verified;
  try {
    if (platform === 'ios') {
      if (!body.transactionId) return json(400, { error: 'transactionId required' });
      v = await verifyApple(body.transactionId);
    } else {
      if (!body.purchaseToken) return json(400, { error: 'purchaseToken required' });
      v = await verifyGoogle(body.purchaseToken);
    }
  } catch (e) {
    const code = String((e as Error)?.message || e);
    console.error('store verify failed', platform, code);
    return json(statutDeLErreur(code), { error: code });
  }

  const admin = createSupabaseAdminClient();

  // A purchase tied to another Lis et Lead account stays with it. But when that
  // account was deleted, the store keeps billing the same person (our deletion
  // dialog says so), who now signs in with this account: Plus follows them,
  // instead of an error at every launch (27 Nov 2026, TestFlight).
  if (v.owner && v.owner.toLowerCase() !== user.id.toLowerCase()) {
    const { data, error: lookup } = await admin.auth.admin.getUserById(v.owner);
    if (data?.user) {
      return json(409, {
        error: platform === 'ios' ? 'APPLE_OTHER_ACCOUNT' : 'GOOGLE_OTHER_ACCOUNT',
      });
    }
    if (lookup && lookup.status !== 404) {
      console.error('store verify owner lookup', lookup.message);
      return json(503, { error: 'OWNER_LOOKUP_FAILED' });
    }
  }

  const { data: ligne, error: lecture } = await admin
    .from('store_subscriptions')
    .select('user_id, status, expires_at')
    .eq('platform', platform)
    .eq('original_id', v.originalId)
    .maybeSingle();

  // Two readers share a phone, and one of them pays: the subscription in its store
  // stays with that one, unless the other asks for it (23 Dec 2026).
  if (body.keepOwner) {
    if (lecture) {
      console.error('store_subscriptions owner read', lecture);
      return json(503, { error: 'read failed' });
    }
    if (ligne && ligne.status === 'active' && ligne.user_id !== user.id) {
      return json(409, { error: 'HELD_BY_OTHER_ACCOUNT' });
    }
  }

  // An iPhone may send an earlier period of a subscription that went on since:
  // what the App Store told us of the latest one stays (23 Dec 2026). Also while the
  // earlier one lasts: the next is paid up to a day before.
  const suite =
    platform === 'ios' &&
    ligne?.status === 'active' &&
    Date.parse(ligne.expires_at) > Math.max(Date.now(), v.expiresAt.getTime())
      ? ligne.expires_at
      : null;
  if (suite && ligne?.user_id === user.id) return json(200, { plan: 'plus', expiresAt: suite });
  const actif = v.active || !!suite;
  const fin = suite ?? v.expiresAt.toISOString();

  const { error } = await admin.from('store_subscriptions').upsert(
    {
      user_id: user.id,
      platform,
      original_id: v.originalId,
      product_id: v.productId,
      status: actif ? 'active' : 'expired',
      expires_at: fin,
      environment: v.environment ?? null,
      checked_at: new Date().toISOString(),
    },
    { onConflict: 'platform,original_id' },
  );
  if (error) {
    console.error('store_subscriptions upsert', error);
    return json(500, { error: 'save failed' });
  }
  enArrierePlan(giveBooksToNewAccount(user.id));
  return json(200, { plan: actif ? 'plus' : 'free', expiresAt: fin });
}
