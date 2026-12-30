import { beforeEach, describe, expect, it, vi } from 'vitest';

// A purchase in the Google Play app: what is checked, and the subscription the
// reader already has, which Google Play refuses to sell again.

vi.hoisted(() => {
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'playstore';
});
const acheter = vi.fn();
const restaurer = vi.fn();
const produits = vi.fn();
/** The session, which a poor network may keep waiting. */
let jeton: () => Promise<string> = async () => 'jeton';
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
  getAccessToken: () => jeton(),
  getSubscriptionPlan: (t: string) => t,
}));
const noterEssai = vi.fn(async (_essai: unknown) => ({}));
vi.mock('@/utils/moisRappel', () => ({ noterEssai }));
vi.mock('@/services/environment', () => ({
  ourApiUrl: (p: string) => `https://exemple.test${p}`,
  isTauriAppPlatform: () => true,
  isWebAppPlatform: () => false,
}));

import {
  acheterPlus,
  finirAchat,
  gererAbonnement,
  REFUS,
  restaurerPlus,
  seraRenouvele,
  seraRenouveleAilleurs,
} from '@/libs/payment/iap/boutiqueAppli';

const achat = (jour = '2026-12-23') => ({
  platform: 'android',
  productId: 'lisetlead_plus',
  purchaseToken: `jeton-${jour}`,
  purchaseDate: `${jour}T10:00:00Z`,
});
const repondre = vi.fn();
const memoire = new Map<string, string>();
const connecter = (id: string | null) => {
  if (id) memoire.set('user', JSON.stringify({ id }));
  else memoire.delete('user');
};
/** The purchase kept until our check answers. */
const note = () => memoire.has('lel-achat-en-cours');
/** The app is opened again. */
const rouvrir = async () => {
  vi.resetModules();
  return import('@/libs/payment/iap/boutiqueAppli');
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
  // The day of the purchase below: its free week has not run out.
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
  memoire.clear();
  ouvertes.length = 0;
  dits.length = 0;
  jeton = async () => 'jeton';
  connecter('u1');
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
    const fin = '2027-12-23T10:00:00.000Z';
    repondre.mockResolvedValue(Response.json({ plan: 'plus', expiresAt: fin }));
    acheter.mockResolvedValue(achat());
    expect(await acheterPlus('lisetlead_plus:annuel')).toEqual({ ok: true, fin });
    expect(noterEssai).not.toHaveBeenCalled();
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
    connecter('u2');
    expect(await finirAchat()).toBeNull();
    connecter('u1');
    vi.useFakeTimers({ now: Date.now() + 31 * 86_400_000 });
    expect(await finirAchat()).toBeNull();
    expect(repondre).not.toHaveBeenCalled();
  });

  it('is finished also after the free days, without a word of a trial', async () => {
    await sansReponse();
    vi.useFakeTimers({ now: Date.now() + 8 * 86_400_000 });
    const fin = '2027-12-30T10:00:00.000Z';
    repondre.mockImplementation(async () => Response.json({ plan: 'plus', expiresAt: fin }));
    expect(await finirAchat()).toEqual({ ok: true, fin });
  });

  // The app may not be opened again before the first payment.
  it('the end of the free days is announced as soon as they are sold', async () => {
    vi.useFakeTimers();
    acheter.mockResolvedValue(achat());
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = acheterPlus('lisetlead_plus:annuel', '59,99 € par an', 7);
    await vi.advanceTimersByTimeAsync(0);
    expect(noterEssai.mock.calls).toEqual([
      [{ fin: '2026-12-30T10:00:00.000Z', prix: '59,99 € par an' }],
    ]);
    await vi.runAllTimersAsync();
    expect(await attente).toEqual({ ok: false, raison: 'verification' });
    expect(noterEssai).toHaveBeenCalledTimes(1);
  });

  it('or once the store says, later, that they were: our check may still be silent', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-23T10:00:00Z') });
    // A card refused, then accepted: the app never heard of the purchase itself.
    acheter.mockResolvedValue({ ...achat(), purchaseState: 'pending' });
    await acheterPlus('lisetlead_plus:annuel', '59,99 € par an', 7);
    expect(noterEssai).not.toHaveBeenCalled();
    restaurer.mockResolvedValue([achat()]);
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = finirAchat();
    await vi.runAllTimersAsync();
    expect((await attente)?.ok).toBe(false);
    expect(noterEssai.mock.calls).toEqual([
      [{ fin: '2026-12-30T10:00:00.000Z', prix: '59,99 € par an' }],
    ]);
  });

  it('and no more, when our check says that there were none', async () => {
    acheter.mockResolvedValue(achat());
    for (const dit of [{ plan: 'plus', expiresAt: '2027-12-23T10:00:00Z' }, { plan: 'free' }]) {
      repondre.mockResolvedValue(Response.json(dit));
      await acheterPlus('lisetlead_plus:annuel', '59,99 € par an', 7);
      expect(noterEssai).toHaveBeenLastCalledWith(null);
    }
  });

  it('nothing is left behind by a purchase that opened, nor by a window closed', async () => {
    acheter.mockResolvedValue(achat());
    expect((await acheterPlus('lisetlead_plus:annuel')).ok).toBe(true);
    expect(note()).toBe(false);
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    expect((await acheterPlus('lisetlead_plus:annuel')).ok).toBe(false);
    expect(note()).toBe(false);
  });
});

describe('paid while the app was closed: it never received the purchase', () => {
  const ouvert = { ok: true, fin: '2026-12-30T10:00:00.000Z', essai: '59,99 € par an' };
  /** The store's window is open, and nothing more is heard. */
  const fermee = async () => {
    acheter.mockReturnValue(new Promise(() => {}));
    void acheterPlus('lisetlead_plus:annuel', '59,99 € par an');
    await vi.waitFor(() => expect(note()).toBe(true));
  };

  it('Google Play says so at the next opening, without a word from the reader', async () => {
    await fermee();
    const appli = await rouvrir();
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    expect(await appli.finirAchat()).toEqual(ouvert);
    expect(note()).toBe(false);
  });

  // Google Play counts a purchase as received as soon as the app hears of it.
  const recu = () => restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'restored' }]);

  it('also when the app heard of it, and was closed before it could note it', async () => {
    await fermee();
    const appli = await rouvrir();
    recu();
    expect(await appli.finirAchat()).toEqual(ouvert);
    expect(note()).toBe(false);
  });

  it('taken in Google Play itself: noted before the network is waited for', async () => {
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    jeton = () => new Promise(() => {});
    void (await rouvrir()).finirAchat();
    await vi.waitFor(() => expect(note()).toBe(true));
    expect(repondre).not.toHaveBeenCalled();
    // The app is closed, and opened again with a network.
    jeton = async () => 'jeton';
    const appli = await rouvrir();
    recu();
    expect((await appli.finirAchat())?.ok).toBe(true);
    expect(note()).toBe(false);
  });

  it('also when the reader’s name was not known at that moment', async () => {
    connecter(null);
    await fermee();
    connecter('u1');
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
    const appli = await rouvrir();
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'restored' }]);
    expect(await appli.finirAchat()).toBeNull();
    expect(restaurer).toHaveBeenCalledTimes(1);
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

describe('Plus is open, and this phone does not know by what', () => {
  let appli: Awaited<ReturnType<typeof rouvrir>>;
  const fin = '2026-12-30T10:00:00.000Z';
  /** What our server says of this account's free days. */
  const compte = (essai: { boutique: string; fin: string; arrete: boolean } | null) =>
    repondre.mockImplementation(async () => Response.json({ essai }));
  beforeEach(async () => {
    memoire.set('token', 'plus');
    appli = await rouvrir();
  });

  it('free days taken with another phone, or before the app was installed again', async () => {
    compte({ boutique: 'ios', fin, arrete: false });
    // Their price is not known here; where they are stopped is.
    expect(await appli.finirAchat()).toEqual({ ok: true, fin, essai: '', chez: 'ios' });
    expect(await appli.finirAchat()).toBeNull();
    expect(repondre).toHaveBeenCalledTimes(1);
    const [url, init] = repondre.mock.calls[0]!;
    expect(url).toBe('https://exemple.test/api/store/verify');
    expect(init.headers).toEqual({ Authorization: 'Bearer jeton' });
  });

  it('stopped already, there: nothing is to be paid, and nothing is said', async () => {
    compte({ boutique: 'ios', fin, arrete: true });
    expect(await appli.finirAchat()).toBeNull();
    expect(memoire.get('lel-achat-connu')).toBe('u1');
  });

  it('what this phone’s store has may be somebody else’s: it is left to them', async () => {
    compte(null);
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'restored' }]);
    expect(await appli.finirAchat()).toBeNull();
    expect(await appli.finirAchat()).toBeNull();
    // Checked, it would be moved to this account, and its owner would lose Plus.
    expect(repondre.mock.calls.filter(([, init]) => init.method === 'POST')).toEqual([]);
  });

  it('a server that does not answer, or does not know how yet, is asked again', async () => {
    repondre.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await appli.finirAchat()).toBeNull();
    repondre.mockResolvedValueOnce(new Response(null, { status: 405 }));
    expect(await appli.finirAchat()).toBeNull();
    expect(memoire.has('lel-achat-connu')).toBe(false);
    // Opened by the site, or given: no free days, and never asked again.
    compte(null);
    expect(await appli.finirAchat()).toBeNull();
    expect(memoire.get('lel-achat-connu')).toBe('u1');
    expect(await appli.finirAchat()).toBeNull();
    expect(repondre).toHaveBeenCalledTimes(3);
  });

  it('known already after a purchase here', async () => {
    acheter.mockResolvedValue(achat());
    await appli.acheterPlus('lisetlead_plus:annuel', '59,99 € par an', 7);
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'restored' }]);
    expect(await appli.finirAchat()).toBeNull();
    expect(repondre).toHaveBeenCalledTimes(1);
  });
});

// One of them pays, with the phone's store account. The other one, signed in there with
// a free account, taps the Plus offer: the store has a subscription, not theirs.
describe('two readers on the same phone', () => {
  /** What our server was told about each purchase sent to it. */
  const envoyes = () => repondre.mock.calls.map(([, init]) => JSON.parse(init.body).keepOwner);
  const oui = () =>
    repondre.mockImplementation(async () =>
      Response.json({ plan: 'plus', expiresAt: '2027-12-23T10:00:00Z' }),
    );
  /** While our server keeps silent; it answers again after. */
  const silence = async <T>(faire: () => Promise<T>): Promise<T> => {
    vi.useFakeTimers();
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = faire();
    await vi.runAllTimersAsync();
    const dit = await attente;
    vi.useRealTimers();
    repondre.mockClear();
    oui();
    return dit;
  };
  const offre = () => acheterPlus('lisetlead_plus:annuel', '59,99 € par an');
  const partage = { ok: false, raison: 'partage' };
  /** The app is opened by this reader. */
  const ouvrirPar = async (id: string) => {
    connecter(id);
    return (await rouvrir()).finirAchat();
  };

  it('the offer never takes the subscription of the one who pays: it says whose it is', async () => {
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    restaurer.mockResolvedValue([achat()]);
    repondre.mockResolvedValue(Response.json({ error: 'x' }, { status: 409 }));
    expect(await acheterPlus('lisetlead_plus:annuel')).toEqual({ ok: false, raison: 'partage' });
    expect(envoyes()).toEqual([true]);
    expect(note()).toBe(false);
    // Tied to it by the store: « Restaurer mes achats » cannot bring it here.
    repondre.mockResolvedValue(Response.json({ error: 'x' }, { status: 409 }));
    expect(await restaurerPlus()).toEqual({ ok: false, raison: 'autre_compte' });
    expect(REFUS.partage).toContain('Restaurer mes achats');
    expect(REFUS.autre_compte).not.toContain('Restaurer mes achats');
  });

  it('« Restaurer mes achats » does, for it was asked; and so does a sale', async () => {
    oui();
    restaurer.mockResolvedValue([achat()]);
    expect((await restaurerPlus()).ok).toBe(true);
    acheter.mockResolvedValue(achat());
    expect((await acheterPlus('lisetlead_plus:annuel')).ok).toBe(true);
    expect(envoyes()).toEqual([undefined, undefined]);
  });

  it('our check never answered: asked again at the next opening, in the same words', async () => {
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    restaurer.mockResolvedValue([achat()]);
    // Never that « votre achat est bien passé », with a button that would take it.
    expect(await silence(offre)).toEqual({ ok: false, raison: 'muette' });
    await (await rouvrir()).finirAchat();
    expect(envoyes()).toEqual([true]);
    await silence(() => restaurerPlus());
    await (await rouvrir()).finirAchat();
    expect(envoyes()).toEqual([undefined]);
  });

  it('one that the app never received is come across too', async () => {
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    await (await rouvrir()).finirAchat();
    expect(envoyes()).toEqual([true]);
    // Somebody else's, and nobody here asked for it: not a word.
    repondre.mockResolvedValue(Response.json({ error: 'x' }, { status: 409 }));
    expect(await (await rouvrir()).finirAchat()).toBeNull();
  });

  it('paid by one of them, and our server does not know it yet: it stays theirs', async () => {
    acheter.mockResolvedValue(achat());
    expect(await silence(offre)).toEqual({ ok: false, raison: 'verification' });
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    expect(await ouvrirPar('u2')).toBeNull();
    expect(await offre()).toEqual(partage);
    expect(await ouvrirPar('u2')).toBeNull();
    expect(repondre).not.toHaveBeenCalled();
    expect((await ouvrirPar('u1'))?.ok).toBe(true);
    expect(envoyes()).toEqual([undefined]);
    expect(note()).toBe(false);
  });

  it('and is still theirs after they touched the offer again', async () => {
    acheter.mockResolvedValue(achat());
    await silence(offre);
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    restaurer.mockResolvedValue([achat()]);
    expect(await silence(offre)).toEqual({ ok: false, raison: 'verification' });
    connecter('u2');
    expect(await offre()).toEqual(partage);
    expect(repondre).not.toHaveBeenCalled();
  });

  it('only come across by the other one, it is no obstacle for who has paid', async () => {
    connecter('u2');
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    restaurer.mockResolvedValue([achat()]);
    await silence(offre);
    connecter('u1');
    expect((await offre()).ok).toBe(true);
    expect(envoyes()).toEqual([true]);
  });

  it('asked for by one, and paid later: the other one’s opening leaves it to them', async () => {
    acheter.mockResolvedValue({ ...achat(), purchaseState: 'pending' });
    await offre();
    restaurer.mockResolvedValue([{ ...achat(), purchaseState: 'purchased' }]);
    expect(await ouvrirPar('u2')).toBeNull();
    expect(repondre).not.toHaveBeenCalled();
    expect((await ouvrirPar('u1'))?.ok).toBe(true);
  });

  it('asked for, paid, and open on the other one’s account by then: says so, once', async () => {
    acheter.mockResolvedValue({ ...achat(), purchaseState: 'pending' });
    await offre();
    restaurer.mockResolvedValue([achat()]);
    repondre.mockResolvedValue(Response.json({ error: 'x' }, { status: 409 }));
    expect(await ouvrirPar('u1')).toEqual(partage);
    expect(await ouvrirPar('u1')).toBeNull();
  });

  it('one signs out while our check is waited for: never sent in the other one’s name', async () => {
    acheter.mockResolvedValue(achat());
    vi.useFakeTimers();
    repondre.mockImplementation(async () => {
      connecter('u2');
      throw new TypeError('Failed to fetch');
    });
    const attente = offre();
    await vi.runAllTimersAsync();
    expect((await attente).ok).toBe(false);
    expect(repondre).toHaveBeenCalledTimes(1);
  });
});

describe('on an iPhone', () => {
  const surIPhone = async () => {
    process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'appstore';
    vi.resetModules();
    const appli = await import('@/libs/payment/iap/boutiqueAppli');
    process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'playstore';
    return appli;
  };
  const vendu = (formule: string, transactionId = 't1') => ({
    platform: 'ios',
    productId: `lisetlead.plus.${formule}`,
    transactionId,
    originalTransactionId: 't1',
    purchaseDate: '2026-12-23T10:00:00Z',
  });

  it('paid by one of two readers, and renewed before our server knew it: still theirs', async () => {
    const appli = await surIPhone();
    acheter.mockResolvedValue(vendu('annuel'));
    vi.useFakeTimers();
    repondre.mockRejectedValue(new TypeError('Failed to fetch'));
    const attente = appli.acheterPlus('lisetlead.plus.annuel');
    await vi.runAllTimersAsync();
    expect(await attente).toEqual({ ok: false, raison: 'verification' });
    vi.useRealTimers();
    repondre.mockClear();
    connecter('u2');
    restaurer.mockResolvedValue([vendu('annuel', 't2')]);
    expect(await appli.acheterPlus('lisetlead.plus.annuel')).toEqual({
      ok: false,
      raison: 'partage',
    });
    expect(repondre).not.toHaveBeenCalled();
  });

  it('a card accepted later, for a formula asked for before another: its trial’s end is said', async () => {
    const appli = await surIPhone();
    acheter.mockRejectedValue('Purchase failed or was cancelled');
    await appli.acheterPlus('lisetlead.plus.annuel', '59,99 € par an');
    await appli.acheterPlus('lisetlead.plus.mensuel', '6,99 € par mois');
    expect(await appli.finirAchat()).toBeNull();
    restaurer.mockResolvedValue([vendu('annuel')]);
    expect(await appli.finirAchat()).toMatchObject({ ok: true, essai: '59,99 € par an' });
    expect(note()).toBe(false);
  });

  it('asks the store nothing without an attempt', async () => {
    const appli = await surIPhone();
    restaurer.mockResolvedValue([vendu('mensuel')]);
    expect(await appli.finirAchat()).toBeNull();
    expect(restaurer).not.toHaveBeenCalled();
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

describe('seraRenouveleAilleurs', () => {
  it('is said by our server, for the reader signed in; or unknown', async () => {
    const fin = '2026-12-30T10:00:00.000Z';
    for (const arrete of [true, false]) {
      const essai = { boutique: 'ios', fin, arrete };
      repondre.mockResolvedValueOnce(Response.json({ essai }));
      expect(await seraRenouveleAilleurs()).toBe(!arrete);
    }
    repondre.mockResolvedValueOnce(Response.json({ essai: null }));
    expect(await seraRenouveleAilleurs()).toBeNull();
    repondre.mockResolvedValueOnce(Response.json({ error: 'x' }, { status: 503 }));
    expect(await seraRenouveleAilleurs()).toBeNull();
    repondre.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await seraRenouveleAilleurs()).toBeNull();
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
