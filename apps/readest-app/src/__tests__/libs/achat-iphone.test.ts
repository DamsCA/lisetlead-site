import { beforeEach, describe, expect, it, vi } from 'vitest';

// A purchase in the App Store app: the iPhone knows, without any window, what this
// reader has already (StoreKit 2, silent). Its password window opens only for a
// reader who taps « Restaurer mes achats ».

vi.hoisted(() => {
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'appstore';
});
const acheter = vi.fn();
const restaurer = vi.fn();
vi.mock('@/utils/open', () => ({ openExternalUrl: () => {} }));
vi.mock('@/utils/event', () => ({ eventDispatcher: { dispatch: () => {} } }));
vi.mock('@/libs/payment/iap/client', () => ({
  fetchAndTransformIAPPlans: async () => [],
  initializeIAP: async () => {},
  fetchIAPProducts: async () => [],
  purchaseIAPProduct: (id: string) => acheter(id),
  restoreIAPPurchases: (silent: boolean) => restaurer(silent),
}));
vi.mock('@/utils/access', () => ({
  getAccessToken: async () => 'jeton',
  getUserID: async () => 'u1',
}));
vi.mock('@/services/environment', () => ({
  ourApiUrl: (p: string) => `https://exemple.test${p}`,
}));

import {
  acheterPlus,
  finirAchat,
  restaurerPlus,
  tropTardPourArreter,
} from '@/libs/payment/iap/boutiqueAppli';

const ANNUEL = 'lisetlead.plus.annuel';
const achat = (transactionId = '2000002', productId = ANNUEL) => ({
  platform: 'ios',
  productId,
  transactionId,
  purchaseDate: '2026-12-23T10:00:00Z',
});
const repondre = vi.fn();
const memoire = new Map<string, string>();
const fin = '2026-12-30T10:00:00.000Z';

beforeEach(() => {
  vi.clearAllMocks();
  memoire.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoire.get(k) ?? null,
    setItem: (k: string, v: string) => void memoire.set(k, String(v)),
    removeItem: (k: string) => void memoire.delete(k),
  });
  vi.stubGlobal('fetch', (...a: unknown[]) => repondre(...a));
  repondre.mockImplementation(async () => Response.json({ plan: 'plus', expiresAt: fin }));
  restaurer.mockResolvedValue([]);
});

describe('an iPhone', () => {
  it('sells, after a look at what the reader has, without any window', async () => {
    acheter.mockResolvedValue(achat());
    expect(await acheterPlus(ANNUEL, '59,99 € par an')).toEqual({
      ok: true,
      fin,
      essai: '59,99 € par an',
    });
    expect(restaurer.mock.calls).toEqual([[true]]);
    expect(JSON.parse(repondre.mock.calls[0]![1].body)).toMatchObject({
      platform: 'ios',
      transactionId: '2000002',
    });
  });

  it('paid already: opens Plus, and sells nothing', async () => {
    restaurer.mockResolvedValue([achat('2000001')]);
    expect((await acheterPlus(ANNUEL)).ok).toBe(true);
    expect(acheter).not.toHaveBeenCalled();
  });

  it('a subscription that is over does not stand in the way of a new one', async () => {
    restaurer.mockResolvedValue([achat('2000001')]);
    repondre.mockImplementationOnce(async () => Response.json({ plan: 'free' }));
    acheter.mockResolvedValue(achat());
    expect((await acheterPlus(ANNUEL)).ok).toBe(true);
    expect(acheter).toHaveBeenCalledTimes(1);
  });

  it('asks for a parent’s approval: says so, and opens Plus once it is given', async () => {
    acheter.mockRejectedValue('Purchase failed: Waiting for approval');
    expect(await acheterPlus(ANNUEL, '59,99 € par an')).toEqual({ ok: false, raison: 'attente' });
    expect(await finirAchat()).toBeNull();
    restaurer.mockResolvedValue([achat()]);
    expect(await finirAchat()).toEqual({ ok: true, fin, essai: '59,99 € par an' });
    expect(await finirAchat()).toBeNull();
  });

  it('says « failed », then sells all the same, once the reader has given another card', async () => {
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    expect(await acheterPlus(ANNUEL, '59,99 € par an')).toEqual({ ok: false, raison: 'ferme' });
    expect(await finirAchat()).toBeNull();
    restaurer.mockResolvedValue([achat()]);
    expect(await finirAchat()).toEqual({ ok: true, fin, essai: '59,99 € par an' });
    expect(memoire.size).toBe(0);
  });

  it('is asked nothing at an opening when no purchase was under way', async () => {
    expect(await finirAchat()).toBeNull();
    expect(restaurer).not.toHaveBeenCalled();
  });

  it('« Restaurer mes achats » may open the App Store’s window; closed, nothing is said', async () => {
    restaurer.mockRejectedValue('Restore cancelled');
    expect(await restaurerPlus()).toEqual({ ok: false, raison: 'ferme' });
    expect(restaurer.mock.calls).toEqual([[false]]);
    restaurer.mockRejectedValue('Restore failed');
    await expect(restaurerPlus()).rejects.toBe('Restore failed');
  });

  it('a trial must be stopped a day before its end', () => {
    const dans = (h: number) => new Date(Date.now() + h * 3_600_000);
    expect(tropTardPourArreter(dans(25), new Date())).toBe(false);
    expect(tropTardPourArreter(dans(23), new Date())).toBe(true);
  });
});
