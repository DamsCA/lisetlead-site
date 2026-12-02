import { describe, it, expect, vi, beforeEach } from 'vitest';

// Google Play Real-Time Developer Notifications (RTDN) webhook handler. The
// Pub/Sub message carries a base64-encoded DeveloperNotification with no user
// id and no trustworthy state, so the handler resolves the user via the stored
// `purchase_token` and re-verifies against the Play Developer API (overriding
// the status for terminal events such as REVOKED/EXPIRED).

const googleMocks = vi.hoisted(() => ({
  verifyPurchase: vi.fn(),
  verifyGoogle: vi.fn(),
}));

// Lis et Lead's own check of a purchase token (GOOGLE_PLAY_SERVICE_ACCOUNT).
vi.mock('@/libs/payment/iap/boutique', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/payment/iap/boutique')>()),
  verifyGoogle: googleMocks.verifyGoogle,
}));

vi.mock('@/libs/payment/iap/google/verifier', () => ({
  getGoogleIAPVerifier: () => ({ verifyPurchase: googleMocks.verifyPurchase }),
}));

const h = vi.hoisted(() => ({ supabase: null as ReturnType<typeof createSupabaseMock> | null }));

vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => h.supabase!.client,
}));

import { handleGoogleNotification } from '@/libs/payment/iap/google/notifications';

type Captures = {
  googleSubUpserts: Array<Record<string, unknown>>;
  planUpdates: Array<Record<string, unknown>>;
  paymentUpdates: Array<Record<string, unknown>>;
  storeUpdates: Array<Record<string, unknown>>;
};

function createSupabaseMock(state: {
  googleSubRow?: unknown;
  paymentRow?: unknown;
  completedPayments?: Array<{ storage_gb: number }>;
  storeRow?: { id: number; user_id: string; checked_at: string | null } | null;
}) {
  const captures: Captures = {
    googleSubUpserts: [],
    planUpdates: [],
    paymentUpdates: [],
    storeUpdates: [],
  };
  const client = {
    from(table: string) {
      switch (table) {
        case 'google_iap_subscriptions':
          return {
            select: () => ({
              eq: () => ({ single: () => Promise.resolve({ data: state.googleSubRow ?? null }) }),
            }),
            upsert: (obj: Record<string, unknown>) => {
              captures.googleSubUpserts.push(obj);
              return Promise.resolve({ data: obj, error: null });
            },
          };
        case 'plans':
          return {
            update: (obj: Record<string, unknown>) => ({
              eq: () => {
                captures.planUpdates.push(obj);
                return Promise.resolve({ data: null, error: null });
              },
            }),
          };
        case 'payments':
          return {
            select: () => ({
              eq: () => ({
                single: () => Promise.resolve({ data: state.paymentRow ?? null }),
                in: () => Promise.resolve({ data: state.completedPayments ?? [] }),
              }),
            }),
            update: (obj: Record<string, unknown>) => ({
              eq: () => {
                captures.paymentUpdates.push(obj);
                return Promise.resolve({ data: null, error: null });
              },
            }),
          };
        // Lis et Lead's own purchases (/api/store/verify), looked up first.
        case 'store_subscriptions':
          return {
            select: () => ({
              eq: () => ({
                eq: () => ({
                  maybeSingle: () => Promise.resolve({ data: state.storeRow ?? null, error: null }),
                }),
              }),
            }),
            update: (obj: Record<string, unknown>) => ({
              eq: () => {
                captures.storeUpdates.push(obj);
                return Promise.resolve({ data: null, error: null });
              },
            }),
          };
        default:
          throw new Error(`unexpected table: ${table}`);
      }
    },
  };
  return { client, captures };
}

const PLUS_PRODUCT = 'com.bilingify.readest.plus.monthly';
const PACKAGE = 'com.bilingify.readest';
const TOKEN = 'purchase-token-1';

const subRow = {
  user_id: 'user-1',
  product_id: PLUS_PRODUCT,
  order_id: 'order-1',
  package_name: PACKAGE,
};

const encode = (notification: Record<string, unknown>) =>
  Buffer.from(JSON.stringify(notification)).toString('base64');

const subscriptionMessage = (notificationType: number) =>
  encode({
    version: '1.0',
    packageName: PACKAGE,
    eventTimeMillis: '1700000000000',
    subscriptionNotification: {
      version: '1.0',
      notificationType,
      purchaseToken: TOKEN,
      subscriptionId: PLUS_PRODUCT,
    },
  });

const activeVerification = () => ({
  success: true,
  status: 'active',
  purchaseDate: new Date(1_700_000_000_000),
  expiresDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
  purchaseType: 'subscription',
  purchaseData: {
    orderId: 'order-1',
    priceAmountMicros: '4990000',
    priceCurrencyCode: 'USD',
    autoRenewing: true,
    purchaseState: 0,
    acknowledgementState: 1,
    quantity: 1,
  },
});

beforeEach(() => {
  googleMocks.verifyPurchase.mockReset();
  googleMocks.verifyPurchase.mockResolvedValue(activeVerification());
});

describe('handleGoogleNotification — subscriptions', () => {
  it('re-verifies and keeps the plan active on renewal', async () => {
    const sb = createSupabaseMock({ googleSubRow: subRow });
    h.supabase = sb;

    const res = await handleGoogleNotification(subscriptionMessage(2)); // SUBSCRIPTION_RENEWED

    expect(res).toMatchObject({ handled: true, status: 'active' });
    expect(sb.captures.googleSubUpserts.at(-1)).toMatchObject({ status: 'active' });
    expect(sb.captures.planUpdates.at(-1)).toEqual({ plan: 'plus', status: 'active' });
  });

  it('forces revocation on SUBSCRIPTION_REVOKED even if the API still reports active', async () => {
    googleMocks.verifyPurchase.mockResolvedValue(activeVerification());
    const sb = createSupabaseMock({ googleSubRow: subRow });
    h.supabase = sb;

    const res = await handleGoogleNotification(subscriptionMessage(12)); // SUBSCRIPTION_REVOKED

    expect(res).toMatchObject({ handled: true, status: 'revoked' });
    expect(sb.captures.planUpdates.at(-1)).toEqual({ plan: 'free', status: 'revoked' });
  });

  it('drops to free on SUBSCRIPTION_EXPIRED', async () => {
    googleMocks.verifyPurchase.mockResolvedValue({
      ...activeVerification(),
      status: 'expired',
      expiresDate: new Date(Date.now() - 1000),
    });
    const sb = createSupabaseMock({ googleSubRow: subRow });
    h.supabase = sb;

    const res = await handleGoogleNotification(subscriptionMessage(13)); // SUBSCRIPTION_EXPIRED

    expect(res).toMatchObject({ handled: true, status: 'expired' });
    expect(sb.captures.planUpdates.at(-1)).toEqual({ plan: 'free', status: 'expired' });
  });

  it('keeps entitlement during the grace period', async () => {
    const sb = createSupabaseMock({ googleSubRow: subRow });
    h.supabase = sb;

    const res = await handleGoogleNotification(subscriptionMessage(6)); // SUBSCRIPTION_IN_GRACE_PERIOD

    expect(res).toMatchObject({ handled: true, status: 'in_grace_period' });
    expect(sb.captures.planUpdates.at(-1)).toEqual({ plan: 'plus', status: 'in_grace_period' });
  });

  it('downgrades to free when re-verification fails on a terminal event', async () => {
    googleMocks.verifyPurchase.mockResolvedValue({ success: false, error: 'gone' });
    const sb = createSupabaseMock({ googleSubRow: subRow });
    h.supabase = sb;

    const res = await handleGoogleNotification(subscriptionMessage(13)); // SUBSCRIPTION_EXPIRED

    expect(res).toMatchObject({ handled: true, status: 'expired' });
    expect(sb.captures.planUpdates.at(-1)).toEqual({ plan: 'free', status: 'expired' });
  });

  it('ignores notifications for an unknown purchase token', async () => {
    const sb = createSupabaseMock({ googleSubRow: null });
    h.supabase = sb;

    const res = await handleGoogleNotification(subscriptionMessage(2));

    expect(res).toMatchObject({ handled: false, reason: 'subscription_not_found' });
    expect(sb.captures.planUpdates).toHaveLength(0);
  });
});

describe('handleGoogleNotification — voided purchases', () => {
  it('revokes a refunded subscription', async () => {
    const sb = createSupabaseMock({ googleSubRow: subRow });
    h.supabase = sb;

    const res = await handleGoogleNotification(
      encode({
        version: '1.0',
        packageName: PACKAGE,
        voidedPurchaseNotification: { purchaseToken: TOKEN, orderId: 'order-1', productType: 1 },
      }),
    );

    expect(res).toMatchObject({ handled: true, status: 'revoked' });
    expect(sb.captures.planUpdates.at(-1)).toEqual({ plan: 'free', status: 'revoked' });
  });

  it('refunds a voided one-time purchase and recomputes storage', async () => {
    const sb = createSupabaseMock({ paymentRow: { user_id: 'user-1' }, completedPayments: [] });
    h.supabase = sb;

    const res = await handleGoogleNotification(
      encode({
        version: '1.0',
        packageName: PACKAGE,
        voidedPurchaseNotification: { purchaseToken: TOKEN, orderId: 'order-1', productType: 2 },
      }),
    );

    expect(res).toMatchObject({ handled: true });
    expect(sb.captures.paymentUpdates.at(-1)).toMatchObject({ status: 'refunded' });
    expect(sb.captures.planUpdates.at(-1)).toMatchObject({ storage_purchased_bytes: 0 });
  });
});

describe('handleGoogleNotification — other', () => {
  it('acknowledges test notifications without processing', async () => {
    h.supabase = createSupabaseMock({});

    const res = await handleGoogleNotification(encode({ testNotification: { version: '1.0' } }));

    expect(res).toMatchObject({ handled: false, reason: 'test_notification' });
  });
});

describe('handleGoogleNotification — Lis et Lead (store_subscriptions)', () => {
  const ligne = { id: 7, user_id: 'lecteur-1', checked_at: '2023-11-14T00:00:00.000Z' };
  const message = (notificationType: number, eventTimeMillis = '1700000000000') =>
    encode({
      version: '1.0',
      packageName: 'com.lisetlead.app',
      eventTimeMillis,
      subscriptionNotification: {
        version: '1.0',
        notificationType,
        purchaseToken: TOKEN,
        subscriptionId: 'lisetlead_plus',
      },
    });

  beforeEach(() => {
    googleMocks.verifyGoogle.mockReset();
    googleMocks.verifyPurchase.mockReset();
    process.env['GOOGLE_IAP_PACKAGE_NAME'] = PACKAGE;
  });

  it('a renewal moves the end date to the one Google gives', async () => {
    const fin = new Date(Date.now() + 30 * 86_400_000);
    googleMocks.verifyGoogle.mockResolvedValue({ active: true, expiresAt: fin });
    const sb = createSupabaseMock({ storeRow: ligne });
    h.supabase = sb;

    const res = await handleGoogleNotification(message(2)); // SUBSCRIPTION_RENEWED

    expect(res).toMatchObject({ handled: true, status: 'active' });
    expect(googleMocks.verifyGoogle).toHaveBeenCalledWith(TOKEN);
    expect(sb.captures.storeUpdates.at(-1)).toMatchObject({
      status: 'active',
      expires_at: fin.toISOString(),
    });
    // The upstream tables are left alone.
    expect(sb.captures.googleSubUpserts).toHaveLength(0);
    expect(googleMocks.verifyPurchase).not.toHaveBeenCalled();
  });

  // Audit of 2 Dec 2026: a forged message must not cut a reader's Plus, so
  // Google is asked before Plus ends; it ends when Google says it is over.
  it('a revocation ends Plus once Google confirms it is over', async () => {
    googleMocks.verifyGoogle.mockResolvedValue({ active: false, expiresAt: null });
    const sb = createSupabaseMock({ storeRow: ligne });
    h.supabase = sb;

    const res = await handleGoogleNotification(message(12)); // SUBSCRIPTION_REVOKED

    expect(res).toMatchObject({ handled: true, status: 'revoked' });
    expect(sb.captures.storeUpdates.at(-1)).toMatchObject({ status: 'revoked' });
    expect(googleMocks.verifyGoogle).toHaveBeenCalledWith(TOKEN);
  });

  it('a refund (voided purchase) ends Plus', async () => {
    googleMocks.verifyGoogle.mockResolvedValue({ active: false, expiresAt: null });
    const sb = createSupabaseMock({ storeRow: ligne });
    h.supabase = sb;

    const res = await handleGoogleNotification(
      encode({
        version: '1.0',
        packageName: 'com.lisetlead.app',
        eventTimeMillis: '1700000000000',
        voidedPurchaseNotification: { purchaseToken: TOKEN, orderId: 'GPA.1', productType: 1 },
      }),
    );

    expect(res).toMatchObject({ handled: true, status: 'revoked' });
    expect(sb.captures.storeUpdates.at(-1)).toMatchObject({ status: 'revoked' });
  });

  it('a notification older than the last check changes nothing', async () => {
    const sb = createSupabaseMock({ storeRow: { ...ligne, checked_at: '2030-01-01T00:00:00Z' } });
    h.supabase = sb;

    const res = await handleGoogleNotification(message(13)); // SUBSCRIPTION_EXPIRED

    expect(res).toMatchObject({ handled: false, reason: 'stale_notification' });
    expect(sb.captures.storeUpdates).toHaveLength(0);
  });

  it('Google out of reach: the notification fails so Pub/Sub sends it again', async () => {
    googleMocks.verifyGoogle.mockRejectedValue(new Error('GOOGLE_UNREACHABLE'));
    h.supabase = createSupabaseMock({ storeRow: ligne });

    await expect(handleGoogleNotification(message(2))).rejects.toThrow('GOOGLE_UNREACHABLE');
  });
});
