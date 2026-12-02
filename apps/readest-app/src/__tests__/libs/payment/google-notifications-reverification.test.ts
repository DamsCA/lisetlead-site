import { beforeEach, describe, expect, it, vi } from 'vitest';

// Google Play notifications for Lis et Lead Plus (store_subscriptions), audit
// of 2 Dec 2026: a revocation, expiry or refund no longer ends Plus on the
// message's word alone. Google is asked first (verifyGoogle, the check of
// /api/store/verify), so a forged message cannot cut someone's Plus.

const g = vi.hoisted(() => ({ verifyGoogle: vi.fn() }));

vi.mock('@/libs/payment/iap/boutique', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/payment/iap/boutique')>()),
  verifyGoogle: g.verifyGoogle,
}));
vi.mock('@/libs/payment/iap/google/verifier', () => ({
  getGoogleIAPVerifier: () => ({ verifyPurchase: vi.fn() }),
}));

const db = vi.hoisted(() => ({
  ligne: null as { id: number; user_id: string; checked_at: string | null } | null,
  maj: [] as Array<Record<string, unknown>>,
}));

vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      if (table !== 'store_subscriptions') throw new Error(`unexpected table: ${table}`);
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({ maybeSingle: () => Promise.resolve({ data: db.ligne, error: null }) }),
          }),
        }),
        update: (valeurs: Record<string, unknown>) => ({
          eq: () => {
            db.maj.push(valeurs);
            return Promise.resolve({ error: null });
          },
        }),
      };
    },
  }),
}));

import { handleGoogleNotification } from '@/libs/payment/iap/google/notifications';

const JETON = 'jeton-achat-1';
const encode = (n: Record<string, unknown>) => Buffer.from(JSON.stringify(n)).toString('base64');
const abonnement = (notificationType: number) =>
  encode({
    packageName: 'com.lisetlead.app',
    eventTimeMillis: '1700000000000',
    subscriptionNotification: {
      notificationType,
      purchaseToken: JETON,
      subscriptionId: 'lisetlead_plus',
    },
  });
const rembourse = () =>
  encode({
    packageName: 'com.lisetlead.app',
    eventTimeMillis: '1700000000000',
    voidedPurchaseNotification: { purchaseToken: JETON, orderId: 'GPA.1', productType: 1 },
  });

const REVOKED = 12;
const EXPIRED = 13;

beforeEach(() => {
  g.verifyGoogle.mockReset();
  db.ligne = { id: 7, user_id: 'lecteur-1', checked_at: '2023-11-14T00:00:00.000Z' };
  db.maj = [];
  delete process.env['GOOGLE_IAP_PACKAGE_NAME'];
});

describe('Lis et Lead Plus: Google is asked before Plus ends', () => {
  it('a revocation Google confirms ends Plus', async () => {
    const fin = new Date(Date.now() - 1000);
    g.verifyGoogle.mockResolvedValue({ active: false, expiresAt: fin });

    const res = await handleGoogleNotification(abonnement(REVOKED));

    expect(g.verifyGoogle).toHaveBeenCalledWith(JETON);
    expect(res).toMatchObject({ handled: true, status: 'revoked' });
    expect(db.maj.at(-1)).toMatchObject({ status: 'revoked', expires_at: fin.toISOString() });
  });

  it('a forged revocation (Google still gives Plus) changes nothing', async () => {
    g.verifyGoogle.mockResolvedValue({ active: true, expiresAt: new Date(Date.now() + 9e8) });

    await expect(handleGoogleNotification(abonnement(REVOKED))).rejects.toThrow(
      'GOOGLE_STILL_ACTIVE',
    );
    expect(db.maj).toHaveLength(0);
  });

  it('an expiry Google confirms ends Plus', async () => {
    g.verifyGoogle.mockResolvedValue({ active: false, expiresAt: new Date(Date.now() - 1000) });

    const res = await handleGoogleNotification(abonnement(EXPIRED));

    expect(res).toMatchObject({ handled: true, status: 'expired' });
    expect(db.maj.at(-1)).toMatchObject({ status: 'expired' });
  });

  it('a token Google no longer knows (410) ends Plus', async () => {
    g.verifyGoogle.mockRejectedValue(new Error('GOOGLE_410'));

    const res = await handleGoogleNotification(abonnement(REVOKED));

    expect(res).toMatchObject({ handled: true, status: 'revoked' });
    expect(db.maj.at(-1)).toMatchObject({ status: 'revoked' });
  });

  it('Google out of reach: nothing changes, Pub/Sub delivers it again', async () => {
    g.verifyGoogle.mockRejectedValue(new Error('GOOGLE_UNREACHABLE'));

    await expect(handleGoogleNotification(abonnement(REVOKED))).rejects.toThrow(
      'GOOGLE_UNREACHABLE',
    );
    expect(db.maj).toHaveLength(0);
  });

  it('a notification older than the last check is ignored without asking Google', async () => {
    db.ligne = { id: 7, user_id: 'lecteur-1', checked_at: '2030-01-01T00:00:00Z' };

    const res = await handleGoogleNotification(abonnement(EXPIRED));

    expect(res).toMatchObject({ handled: false, reason: 'stale_notification' });
    expect(g.verifyGoogle).not.toHaveBeenCalled();
    expect(db.maj).toHaveLength(0);
  });

  it('a refund Google confirms (subscription ended) ends Plus', async () => {
    g.verifyGoogle.mockResolvedValue({ active: false, expiresAt: new Date(Date.now() - 1000) });

    const res = await handleGoogleNotification(rembourse());

    expect(res).toMatchObject({ handled: true, status: 'revoked' });
    expect(db.maj.at(-1)).toMatchObject({ status: 'revoked' });
  });

  it('a refund while Google still gives Plus (forged, or one past order) keeps Plus', async () => {
    g.verifyGoogle.mockResolvedValue({ active: true, expiresAt: new Date(Date.now() + 9e8) });

    const res = await handleGoogleNotification(rembourse());

    expect(res).toMatchObject({ handled: false, reason: 'store_still_active' });
    expect(db.maj).toHaveLength(0);
  });
});
