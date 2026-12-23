// Lis et Lead Plus bought in the phone apps (25 Nov 2026). The app sends the
// purchase it just received; we ask Apple or Google whether it is real and
// still valid (libs/payment/iap/boutique.ts), then record it in
// public.store_subscriptions. The token hook turns a valid one into the
// « plus » plan (ouiread-boutiques.sql).
import { createSupabaseAdminClient } from '@/utils/supabase';
import { validateUserAndToken } from '@/utils/access';
import {
  statutDeLErreur,
  verifyApple,
  verifyGoogle,
  type Verified,
} from '@/libs/payment/iap/boutique';

export const dynamic = 'force-dynamic';

const json = (status: number, body: unknown) => Response.json(body, { status });

// ---------- Routes ----------

/**
 * What this account has in the stores, whichever phone it was taken with: since when,
 * and until when. The app tells the end of the free days by it. Read only: what a
 * phone's store has may be somebody else's, and would be moved to this account.
 */
export async function GET(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json(401, { error: 'NOT_AUTHENTICATED' });
  const { data, error } = await createSupabaseAdminClient()
    .from('store_subscriptions')
    .select('created_at, expires_at')
    .eq('user_id', user.id)
    .eq('status', 'active')
    .gt('expires_at', new Date().toISOString());
  if (error) {
    console.error('store_subscriptions read', error);
    return json(503, { error: 'read failed' });
  }
  return json(200, {
    abonnements: (data ?? []).map((l) => ({ depuis: l.created_at, fin: l.expires_at })),
  });
}

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json(401, { error: 'NOT_AUTHENTICATED' });

  let body: {
    platform?: string;
    productId?: string;
    purchaseToken?: string;
    transactionId?: string;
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

  // An iPhone may send an earlier period of a subscription that went on since:
  // what the App Store told us of the latest one stays (23 Dec 2026). Also while the
  // earlier one lasts: the next is paid up to a day before.
  if (platform === 'ios') {
    const { data: suite } = await admin
      .from('store_subscriptions')
      .select('expires_at')
      .eq('platform', platform)
      .eq('original_id', v.originalId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .gt('expires_at', new Date(Math.max(Date.now(), v.expiresAt.getTime())).toISOString())
      .maybeSingle();
    if (suite) return json(200, { plan: 'plus', expiresAt: suite.expires_at });
  }

  const { error } = await admin.from('store_subscriptions').upsert(
    {
      user_id: user.id,
      platform,
      original_id: v.originalId,
      product_id: v.productId,
      status: v.active ? 'active' : 'expired',
      expires_at: v.expiresAt.toISOString(),
      environment: v.environment ?? null,
      checked_at: new Date().toISOString(),
    },
    { onConflict: 'platform,original_id' },
  );
  if (error) {
    console.error('store_subscriptions upsert', error);
    return json(500, { error: 'save failed' });
  }
  return json(200, { plan: v.active ? 'plus' : 'free', expiresAt: v.expiresAt.toISOString() });
}
