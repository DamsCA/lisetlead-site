import { beforeEach, describe, expect, it, vi } from 'vitest';

// A purchase in the Google Play app: what is checked, and the subscription the
// reader already has, which Google Play refuses to sell again.

vi.hoisted(() => {
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'playstore';
});
const acheter = vi.fn();
const restaurer = vi.fn();
vi.mock('@/libs/payment/iap/client', () => ({
  fetchAndTransformIAPPlans: async () => [],
  purchaseIAPProduct: (id: string) => acheter(id),
  restoreIAPPurchases: () => restaurer(),
}));
vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));
vi.mock('@/services/environment', () => ({
  ourApiUrl: (p: string) => `https://exemple.test${p}`,
  isTauriAppPlatform: () => true,
  isWebAppPlatform: () => false,
}));

import { acheterPlus, restaurerPlus } from '@/libs/payment/iap/boutiqueAppli';

const achat = (jour = '2026-12-23') => ({
  platform: 'android',
  productId: 'lisetlead_plus',
  purchaseToken: `jeton-${jour}`,
  purchaseDate: `${jour}T10:00:00Z`,
});
const repondre = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.stubGlobal('fetch', (...a: unknown[]) => repondre(...a));
  repondre.mockResolvedValue(
    Response.json({ plan: 'plus', expiresAt: '2026-12-30T10:00:00.000Z' }),
  );
  restaurer.mockResolvedValue([]);
});

describe('acheterPlus', () => {
  it('checks what the store sold', async () => {
    acheter.mockResolvedValue(achat());
    expect(await acheterPlus('lisetlead_plus:annuel')).toEqual({
      ok: true,
      fin: '2026-12-30T10:00:00.000Z',
    });
    const [url, init] = repondre.mock.calls[0]!;
    expect(url).toBe('https://exemple.test/api/store/verify');
    expect(JSON.parse(init.body)).toEqual({
      platform: 'android',
      productId: 'lisetlead_plus',
      purchaseToken: 'jeton-2026-12-23',
    });
    expect(restaurer).not.toHaveBeenCalled();
  });

  it('a window closed is nothing to talk about', async () => {
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    expect(await acheterPlus('lisetlead_plus:annuel')).toEqual({ ok: false, raison: 'ferme' });
    expect(repondre).not.toHaveBeenCalled();
  });

  it('a subscription already paid is found, and opens Plus', async () => {
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    restaurer.mockResolvedValue([achat('2026-12-01'), achat('2026-12-20')]);
    expect((await acheterPlus('lisetlead_plus:annuel')).ok).toBe(true);
    expect(JSON.parse(repondre.mock.calls[0]![1].body).purchaseToken).toBe('jeton-2026-12-20');
  });

  it('paid, and our check answers at the third time only', async () => {
    vi.useFakeTimers();
    acheter.mockResolvedValue(achat());
    repondre
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(Response.json({ error: 'save failed' }, { status: 500 }))
      .mockResolvedValueOnce(
        Response.json({ plan: 'plus', expiresAt: '2026-12-30T10:00:00.000Z' }),
      );
    const attente = acheterPlus('lisetlead_plus:mensuel');
    await vi.runAllTimersAsync();
    expect((await attente).ok).toBe(true);
    expect(repondre).toHaveBeenCalledTimes(3);
  });

  it('paid, and our check never answers: says it is paid', async () => {
    vi.useFakeTimers();
    acheter.mockResolvedValue(achat());
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = acheterPlus('lisetlead_plus:mensuel');
    await vi.runAllTimersAsync();
    expect(await attente).toEqual({ ok: false, raison: 'verification' });
  });
});

describe('restaurerPlus', () => {
  it('nothing bought: says so', async () => {
    expect(await restaurerPlus()).toEqual({ ok: false, raison: 'aucun' });
  });

  it('tied to another account: says so', async () => {
    restaurer.mockResolvedValue([achat()]);
    repondre.mockResolvedValue(Response.json({ error: 'GOOGLE_OTHER_ACCOUNT' }, { status: 409 }));
    expect(await restaurerPlus()).toEqual({ ok: false, raison: 'autre_compte' });
  });
});
