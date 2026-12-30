import { beforeEach, describe, expect, it, vi } from 'vitest';

// A purchase in the App Store app: the iPhone knows, without any window, what this
// reader has already (StoreKit 2, silent). Its password window opens only for a
// reader who taps « Restaurer mes achats ».

vi.hoisted(() => {
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'appstore';
});
const acheter = vi.fn();
const restaurer = vi.fn();
const ecouter = vi.fn(async () => {});
vi.mock('@/utils/open', () => ({ openExternalUrl: () => {} }));
vi.mock('@/utils/event', () => ({ eventDispatcher: { dispatch: () => {} } }));
vi.mock('@/libs/payment/iap/client', () => ({
  fetchAndTransformIAPPlans: async () => [],
  initializeIAP: () => ecouter(),
  fetchIAPProducts: async () => [],
  purchaseIAPProduct: (id: string) => acheter(id),
  restoreIAPPurchases: (silent: boolean) => restaurer(silent),
}));
vi.mock('@/utils/access', () => ({
  getAccessToken: async () => 'jeton',
  getUserID: async () => 'u1',
  getSubscriptionPlan: (t: string) => t,
}));
const noterEssai = vi.fn(async (_essai: unknown) => ({}));
vi.mock('@/utils/moisRappel', () => ({ noterEssai }));
vi.mock('@/services/environment', () => ({
  ourApiUrl: (p: string) => `https://exemple.test${p}`,
}));

import {
  acheterPlus,
  finirAchat,
  pourNeRienPayer,
  restaurerPlus,
  tropTardPourArreter,
} from '@/libs/payment/iap/boutiqueAppli';

const ANNUEL = 'lisetlead.plus.annuel';
const MENSUEL = 'lisetlead.plus.mensuel';
const achat = (transactionId = '2000002', productId = ANNUEL, jour = '2026-12-23') => ({
  platform: 'ios',
  productId,
  transactionId,
  purchaseDate: `${jour}T10:00:00Z`,
});
const repondre = vi.fn();
const memoire = new Map<string, string>();
const fin = '2026-12-30T10:00:00.000Z';

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  // The day of the purchase below: its free week has not run out.
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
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
    expect(memoire.has('lel-achat-en-cours')).toBe(false);
  });

  it('sells the other formula, asked for before: its price is the one said', async () => {
    acheter.mockRejectedValueOnce('Purchase failed or was cancelled');
    await acheterPlus(ANNUEL, '59,99 € par an', 7);
    acheter.mockResolvedValue(achat());
    expect(await acheterPlus(MENSUEL, '6,99 € par mois', 7)).toEqual({
      ok: true,
      fin,
      essai: '59,99 € par an',
    });
    expect(noterEssai).toHaveBeenLastCalledWith({ fin, prix: '59,99 € par an' });
  });

  it('never says the price of a formula it did not sell', async () => {
    acheter.mockResolvedValue(achat());
    expect(await acheterPlus(MENSUEL, '6,99 € par mois', 7)).toEqual({ ok: true, fin, essai: '' });
    expect(noterEssai).not.toHaveBeenCalled();
  });

  it('our check never answered, and the free days are over: Plus opens by what is paid since', async () => {
    vi.useFakeTimers();
    acheter.mockResolvedValue(achat());
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = acheterPlus(ANNUEL, '59,99 € par an', 7);
    await vi.runAllTimersAsync();
    expect(await attente).toEqual({ ok: false, raison: 'verification' });
    vi.useRealTimers();
    // Checked now, the first one would say that Plus is over.
    repondre.mockReset();
    repondre.mockImplementation(async (_url: string, { body }: { body: string }) =>
      Response.json(
        JSON.parse(body).transactionId === '2000003'
          ? { plan: 'plus', expiresAt: '2027-12-30T10:00:00Z' }
          : { plan: 'free' },
      ),
    );
    restaurer.mockResolvedValue([achat('2000003', ANNUEL, '2026-12-30')]);
    expect(await finirAchat()).toEqual({ ok: true, fin: '2027-12-30T10:00:00Z' });
    expect(await finirAchat()).toBeNull();
  });

  it('Plus taken with another phone: its free days are found once, without any window', async () => {
    memoire.set('token', 'plus');
    memoire.set('user', JSON.stringify({ id: 'u1' }));
    repondre.mockImplementation(async () =>
      Response.json({ essai: { boutique: 'android', fin, arrete: false } }),
    );
    expect(await finirAchat()).toEqual({ ok: true, fin, essai: '', chez: 'android' });
    expect(await finirAchat()).toBeNull();
    expect(repondre).toHaveBeenCalledTimes(1);
    // The App Store of this phone may be somebody else's, and nothing is under way.
    expect(restaurer).not.toHaveBeenCalled();
    expect(ecouter).not.toHaveBeenCalled();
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

  it('« Restaurer », without a network: finished at the next opening, as it was asked for', async () => {
    vi.useFakeTimers();
    restaurer.mockResolvedValue([achat()]);
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = restaurerPlus();
    await vi.runAllTimersAsync();
    expect(await attente).toEqual({ ok: false, raison: 'verification' });
    vi.useRealTimers();
    repondre.mockClear();
    repondre.mockImplementation(async () => Response.json({ plan: 'plus', expiresAt: fin }));
    expect((await finirAchat())?.ok).toBe(true);
    expect(JSON.parse(repondre.mock.calls[0]![1].body).keepOwner).toBeUndefined();
    // Looked at before a sale, nobody asked for it.
    await acheterPlus(ANNUEL);
    expect(JSON.parse(repondre.mock.calls[1]![1].body).keepOwner).toBe(true);
  });

  it('a trial is stopped in the store that has it', () => {
    expect(pourNeRienPayer()).toBe(
      'Pour ne rien payer, arrêtez-le au moins 24 heures avant, dans l’App Store.',
    );
    expect(pourNeRienPayer('ios', 'avec ce bouton')).toBe(
      'Pour ne rien payer, arrêtez-le au moins 24 heures avant, avec ce bouton.',
    );
    expect(pourNeRienPayer('android')).toBe(
      'Pour ne rien payer, arrêtez-le avant, dans Google Play, sur l’appareil où vous l’avez pris.',
    );
  });

  it('a trial must be stopped a day before its end', () => {
    const dans = (h: number) => new Date(Date.now() + h * 3_600_000);
    expect(tropTardPourArreter(dans(25), new Date())).toBe(false);
    expect(tropTardPourArreter(dans(23), new Date())).toBe(true);
    expect(tropTardPourArreter(dans(23), new Date(), 'android')).toBe(false);
  });
});
