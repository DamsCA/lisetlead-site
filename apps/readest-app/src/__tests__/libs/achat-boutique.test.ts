import { beforeEach, describe, expect, it, vi } from 'vitest';

// A purchase in the Google Play app: what is checked, and the subscription the
// reader already has, which Google Play refuses to sell again.

vi.hoisted(() => {
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'playstore';
});
const acheter = vi.fn();
const restaurer = vi.fn();
const produits = vi.fn();
let lecteur: string | null = 'u1';
const ouvertes: string[] = [];
const dits: string[] = [];
vi.mock('@/utils/open', () => ({ openExternalUrl: (u: string) => void ouvertes.push(u) }));
vi.mock('@/utils/event', () => ({
  eventDispatcher: { dispatch: (_: string, d: { message: string }) => void dits.push(d.message) },
}));
vi.mock('@/libs/payment/iap/client', () => ({
  fetchAndTransformIAPPlans: async () => [],
  initializeIAP: async () => {},
  fetchIAPProducts: () => produits(),
  purchaseIAPProduct: (id: string) => acheter(id),
  restoreIAPPurchases: () => restaurer(),
}));
vi.mock('@/utils/access', () => ({
  getAccessToken: async () => 'jeton',
  getUserID: async () => lecteur,
}));
vi.mock('@/services/environment', () => ({
  ourApiUrl: (p: string) => `https://exemple.test${p}`,
  isTauriAppPlatform: () => true,
  isWebAppPlatform: () => false,
}));

import {
  acheterPlus,
  finirAchat,
  gererAbonnement,
  restaurerPlus,
  seraRenouvele,
} from '@/libs/payment/iap/boutiqueAppli';

const achat = (jour = '2026-12-23') => ({
  platform: 'android',
  productId: 'lisetlead_plus',
  purchaseToken: `jeton-${jour}`,
  purchaseDate: `${jour}T10:00:00Z`,
});
const repondre = vi.fn();
const memoire = new Map<string, string>();

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  memoire.clear();
  ouvertes.length = 0;
  dits.length = 0;
  lecteur = 'u1';
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoire.get(k) ?? null,
    setItem: (k: string, v: string) => void memoire.set(k, String(v)),
    removeItem: (k: string) => void memoire.delete(k),
  });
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

  it('a store that cannot be reached is not a window closed', async () => {
    acheter.mockRejectedValue('Product not found');
    expect(await acheterPlus('lisetlead.plus.annuel')).toEqual({ ok: false, raison: 'muette' });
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

  it('paid with cash or a bank that answers later: nothing is open yet, and it says so', async () => {
    acheter.mockResolvedValue({ ...achat(), purchaseState: 'pending' });
    expect(await acheterPlus('lisetlead_plus:annuel', '59,99 € par an')).toEqual({
      ok: false,
      raison: 'attente',
    });
    expect(repondre).not.toHaveBeenCalled();
    // Once it is paid, Google Play says so at an opening.
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    expect(await finirAchat()).toMatchObject({ ok: true, essai: '59,99 € par an' });
  });

  it('paid, and the network hangs: our check is asked again, never waited for without end', async () => {
    vi.useFakeTimers();
    acheter.mockResolvedValue(achat());
    repondre.mockImplementation(
      (_url: string, { signal }: RequestInit) =>
        new Promise((_, non) => signal!.addEventListener('abort', () => non(signal!.reason))),
    );
    const attente = acheterPlus('lisetlead_plus:mensuel');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await attente).toEqual({ ok: false, raison: 'verification' });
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

describe('paid, and the app is closed before our check answers', () => {
  const sansReponse = async () => {
    vi.useFakeTimers();
    acheter.mockResolvedValue(achat());
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = acheterPlus('lisetlead_plus:annuel', '59,99 € par an');
    await vi.runAllTimersAsync();
    expect(await attente).toEqual({ ok: false, raison: 'verification' });
    vi.useRealTimers();
    repondre.mockReset();
    repondre.mockImplementation(async () =>
      Response.json({ plan: 'plus', expiresAt: '2026-12-30T10:00:00.000Z' }),
    );
  };
  const ouvert = { ok: true, fin: '2026-12-30T10:00:00.000Z', essai: '59,99 € par an' };

  it('is finished at the next opening, with the end of its free days, and only once', async () => {
    await sansReponse();
    expect(await finirAchat()).toEqual(ouvert);
    expect(JSON.parse(repondre.mock.calls[0]![1].body).purchaseToken).toBe('jeton-2026-12-23');
    expect(await finirAchat()).toBeNull();
    expect(repondre).toHaveBeenCalledTimes(1);
  });

  it('is found by « Restaurer mes achats » with the end of its free days', async () => {
    await sansReponse();
    restaurer.mockResolvedValue([achat()]);
    expect(await restaurerPlus()).toEqual(ouvert);
    expect(await finirAchat()).toBeNull();
  });

  it('stays with the reader who paid, and is not asked for ever', async () => {
    await sansReponse();
    lecteur = 'u2';
    expect(await finirAchat()).toBeNull();
    lecteur = 'u1';
    vi.useFakeTimers({ now: Date.now() + 8 * 86_400_000 });
    expect(await finirAchat()).toBeNull();
    expect(repondre).not.toHaveBeenCalled();
  });

  it('nothing is left behind by a purchase that opened, nor by a window closed', async () => {
    acheter.mockResolvedValue(achat());
    expect((await acheterPlus('lisetlead_plus:annuel')).ok).toBe(true);
    expect(memoire.size).toBe(0);
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    expect((await acheterPlus('lisetlead_plus:annuel')).ok).toBe(false);
    expect(memoire.size).toBe(0);
  });
});

describe('paid while the app was closed: it never received the purchase', () => {
  const ouvert = { ok: true, fin: '2026-12-30T10:00:00.000Z', essai: '59,99 € par an' };
  /** The store's window is open, and nothing more is heard. */
  const fermee = async () => {
    acheter.mockReturnValue(new Promise(() => {}));
    void acheterPlus('lisetlead_plus:annuel', '59,99 € par an');
    await vi.waitFor(() => expect(memoire.size).toBe(1));
  };
  /** The app is opened again. */
  const rouvrir = async () => {
    vi.resetModules();
    return import('@/libs/payment/iap/boutiqueAppli');
  };

  it('Google Play says so at the next opening, without a word from the reader', async () => {
    await fermee();
    const appli = await rouvrir();
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    expect(await appli.finirAchat()).toEqual(ouvert);
    expect(memoire.size).toBe(0);
  });

  it('also when the reader’s name was not known at that moment', async () => {
    lecteur = null;
    await fermee();
    lecteur = 'u1';
    const appli = await rouvrir();
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    expect(await appli.finirAchat()).toEqual(ouvert);
  });

  it('is never looked for while the store’s window is open, nor twice at once', async () => {
    const appli = await rouvrir();
    let vendre: (a: unknown) => void = () => {};
    acheter.mockReturnValue(new Promise((r) => (vendre = r)));
    const attente = appli.acheterPlus('lisetlead_plus:annuel');
    await vi.waitFor(() => expect(acheter).toHaveBeenCalled());
    expect(await appli.finirAchat()).toBeNull();
    expect(restaurer).not.toHaveBeenCalled();
    vendre(achat());
    expect((await attente).ok).toBe(true);
    await Promise.all([appli.finirAchat(), appli.finirAchat()]);
    expect(restaurer).toHaveBeenCalledTimes(1);
  });

  it('one already received is left alone: it may be another account’s', async () => {
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'restored' }]);
    expect(await finirAchat()).toBeNull();
    expect(repondre).not.toHaveBeenCalled();
  });

  it('bought again: the end of its free days is still said', async () => {
    await fermee();
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    restaurer.mockResolvedValue([achat()]);
    // The store has no free days to offer any more.
    expect(await acheterPlus('lisetlead_plus:annuel')).toEqual(ouvert);
  });

  it('the store refuses, and « Restaurer mes achats » still knows of the free days', async () => {
    await fermee();
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    expect((await acheterPlus('lisetlead_plus:annuel')).ok).toBe(false);
    restaurer.mockResolvedValue([achat()]);
    expect(await restaurerPlus()).toEqual(ouvert);
  });
});

describe('gererAbonnement', () => {
  it('opens the store’s page, also when the store does not answer', async () => {
    produits.mockResolvedValue([{ id: 'm', renews: true }]);
    await gererAbonnement();
    produits.mockRejectedValue(new Error('no store'));
    await gererAbonnement();
    expect(ouvertes).toHaveLength(2);
    expect(ouvertes[0]).toMatch(/^https:\/\/play\.google\.com\/store\/account\/subscriptions/);
    expect(dits).toEqual([]);
  });

  it('says when the subscription was not taken with this phone', async () => {
    produits.mockResolvedValue([{ id: 'm', renews: null }, { id: 'a' }]);
    await gererAbonnement();
    expect(ouvertes).toEqual([]);
    expect(dits[0]).toMatch(/^Cet abonnement n’a pas été pris avec ce téléphone/);
  });
});

describe('seraRenouvele', () => {
  it('stopped, going on, or unknown', async () => {
    produits.mockResolvedValue([
      { id: 'm', renews: false },
      { id: 'a', renews: false },
    ]);
    expect(await seraRenouvele()).toBe(false);
    produits.mockResolvedValue([
      { id: 'm', renews: null },
      { id: 'a', renews: true },
    ]);
    expect(await seraRenouvele()).toBe(true);
    produits.mockResolvedValue([{ id: 'm', renews: null }, { id: 'a' }]);
    expect(await seraRenouvele()).toBeNull();
    produits.mockResolvedValue([]);
    expect(await seraRenouvele()).toBeNull();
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
