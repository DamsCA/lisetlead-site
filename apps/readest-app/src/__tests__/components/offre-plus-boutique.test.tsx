import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The Plus window and the month's offer in the store apps. Apple refuses a free
// trial shown more clearly than the amount billed (guideline 3.1.2(c)): the price
// stands on its own, the button says it, and « gratuit » is only in small print.

// The theme store reads it as soon as it is loaded.
const memoire = vi.hoisted(() => {
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'appstore';
  const m = new Map<string, string>();
  const stockage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: stockage, configurable: true });
  return m;
});

const refresh = vi.fn(async () => {});
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, refresh }) }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/services/environment', () => ({
  isWebAppPlatform: () => false,
  getAPIBaseUrl: () => '/api',
}));
const mesures: string[] = [];
vi.mock('@/utils/mesure', () => ({ mesurer: (e: string) => void mesures.push(e) }));
let annonce: { le: string; etat: string; arrete?: boolean } = {
  le: '28 décembre',
  etat: 'actives',
};
const noterEssai = vi.fn(async (_essai: unknown) => annonce);
vi.mock('@/utils/moisRappel', () => ({ noterEssai }));
const activerRappel = vi.fn(async () => 'actives');
vi.mock('@/utils/rappelAppli', () => ({ activerRappel }));
vi.mock('@/utils/open', () => ({ openExternalUrl: () => {} }));
let jours = 7;
let joursAn = 7;
const formules = () => ({
  mois: { id: 'mensuel', prix: 699, devise: 'EUR', essaiJours: jours },
  an: { id: 'annuel', prix: 5999, devise: 'EUR', essaiJours: joursAn },
});
let muette = false;
const acheterPlus = vi.fn();
const restaurerPlus = vi.fn();
const finirAchat = vi.fn(async (): Promise<unknown> => null);
vi.mock('@/libs/payment/iap/boutiqueAppli', async (original) => ({
  ...(await original<typeof import('@/libs/payment/iap/boutiqueAppli')>()),
  chargerFormules: async () => (muette ? { mois: null, an: null } : formules()),
  acheterPlus: (...a: unknown[]) => acheterPlus(...a),
  finirAchat: () => finirAchat(),
  restaurerPlus: () => restaurerPlus(),
}));

import { Offre } from '@/app/mois/Offre';
import OffrePlus from '@/components/OffrePlus';
import { eventDispatcher } from '@/utils/event';
import { offrirPlus, peutOffrirPlus, PLUS_OUVERT } from '@/utils/offrePlus';

beforeEach(() => {
  memoire.clear();
  jours = 7;
  joursAn = 7;
  muette = false;
  annonce = { le: '28 décembre', etat: 'actives' };
  mesures.length = 0;
  vi.clearAllMocks();
  window.history.replaceState(null, '', '/library');
});
afterEach(cleanup);

const boutonsEtTitres = () =>
  [...document.querySelectorAll('button, h1, h2')].map((e) => e.textContent ?? '');
const sansGratuit = () =>
  expect(boutonsEtTitres().filter((t) => /gratuit(e|es|s)?\b/i.test(t))).toEqual([]);

describe('OffrePlus in a store app', () => {
  it('opens there too, once a day for the voice and the translation', () => {
    expect(offrirPlus({ raison: 'voix' })).toBe(true);
    expect(peutOffrirPlus('voix')).toBe(false);
    expect(offrirPlus({ raison: 'traduction' })).toBe(true);
  });

  const ouvrir = async () => {
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'livre', livre: 'La mémoire' });
    });
    await screen.findByText(/^(Gratuit pendant|6,99\s€ par mois,)/);
  };

  it('with a trial, the price stands first and the button says it', async () => {
    await ouvrir();
    expect(document.querySelector('.lel-offre__montant')?.textContent).toMatch(
      /^6,99\s€ par mois$/,
    );
    expect(screen.getByRole('button', { name: /^Essayer 7 jours, puis 6,99\s€$/ })).toBeTruthy();
    expect(
      screen.getByText(/^Gratuit pendant 7 jours, puis 6,99\s€ par mois, jusqu’à ce que vous/),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Conditions' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Confidentialité' })).toBeTruthy();
    sansGratuit();
  });

  it('without a trial, no word of one', async () => {
    jours = 0;
    joursAn = 0;
    await ouvrir();
    expect(screen.getByRole('button', { name: 'Passer à Plus' })).toBeTruthy();
    expect(screen.getByText(/^6,99\s€ par mois, jusqu’à ce que vous l’arrêtiez dans/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/gratuit|essa(i|yer)/i);
  });
});

describe('a purchase from that window', () => {
  const ouvrir = async (detail = { raison: 'livre', livre: 'La mémoire', id: 'memoire' }) => {
    render(<OffrePlus />);
    act(() => {
      offrirPlus(detail as Parameters<typeof offrirPlus>[0]);
    });
    await screen.findByText(/^Gratuit pendant 7 jours/);
  };
  const toucher = (nom: RegExp | string) =>
    fireEvent.click(screen.getByRole('button', { name: nom }));

  it('opens Plus on the spot, says when the trial ends, and leads back', async () => {
    const essai = '6,99 € par mois';
    acheterPlus.mockResolvedValue({ ok: true, fin: '2026-12-30T10:00:00.000Z', essai });
    await ouvrir();
    toucher(/^Essayer 7 jours/);
    expect(await screen.findByText('Lis et Lead Plus est ouvert')).toBeTruthy();
    expect(acheterPlus).toHaveBeenCalledWith(
      'mensuel',
      expect.stringMatching(/^6,99\s€ par mois$/),
      7,
    );
    // Apple charges for a trial stopped in its last day.
    expect(document.body.textContent).toContain(
      'Votre essai se termine le 30 décembre. Pour ne rien payer, arrêtez-le au moins 24 heures avant, dans l’App Store. Un rappel viendra le 28 décembre.',
    );
    expect(screen.getByRole('button', { name: 'Ouvrir le livre' })).toBeTruthy();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(noterEssai).toHaveBeenCalledWith({ fin: '2026-12-30T10:00:00.000Z', prix: essai });
    expect(mesures).toContain('achat_reussi');
  });

  it('by the year, says the year’s price at the end of the trial', async () => {
    acheterPlus.mockResolvedValue({ ok: true, fin: '2026-12-30T10:00:00.000Z' });
    await ouvrir({ raison: 'voix' } as never);
    toucher(/^Ou à l’année/);
    expect(await screen.findByRole('button', { name: 'Reprendre ma lecture' })).toBeTruthy();
    expect(acheterPlus).toHaveBeenCalledWith(
      'annuel',
      expect.stringMatching(/^59,99\s€ par an$/),
      7,
    );
  });

  it('a formula without free days never says that its trial ends', async () => {
    joursAn = 0;
    acheterPlus.mockResolvedValue({ ok: true, fin: '2027-12-23T10:00:00.000Z' });
    await ouvrir();
    toucher(/^Ou à l’année/);
    expect(await screen.findByText('Lis et Lead Plus est ouvert')).toBeTruthy();
    expect(acheterPlus).toHaveBeenCalledWith('annuel', undefined, 0);
    expect(document.body.textContent).not.toMatch(/Votre essai se termine/);
  });

  it('paid the last time, and not open yet: finished without a word from the reader', async () => {
    finirAchat.mockResolvedValueOnce({
      ok: true,
      fin: '2026-12-30T10:00:00.000Z',
      essai: '59,99 € par an',
    });
    render(<OffrePlus />);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(noterEssai).toHaveBeenCalledWith({
      fin: '2026-12-30T10:00:00.000Z',
      prix: '59,99 € par an',
    });
    // Free days: the reader is told when they end.
    expect(await screen.findByText('Lis et Lead Plus est ouvert')).toBeTruthy();
    expect(document.body.textContent).toContain('Votre essai se termine le 30 décembre.');
    toucher('Continuer');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('the same without free days: a word in passing, no window', async () => {
    finirAchat.mockResolvedValueOnce({ ok: true, fin: '2027-12-30T10:00:00.000Z' });
    render(<OffrePlus />);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(noterEssai).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asked for, paid, and open on another account: says where, and how to bring it here', async () => {
    const dits: string[] = [];
    const entendre = (e: CustomEvent) => void dits.push(e.detail.message);
    eventDispatcher.on('toast', entendre);
    render(<OffrePlus />);
    await waitFor(() => expect(finirAchat).toHaveBeenCalledTimes(1));
    for (const raison of ['muette', 'partage', 'autre_compte']) {
      finirAchat.mockResolvedValueOnce({ ok: false, raison });
      await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    }
    eventDispatcher.off('toast', entendre);
    expect(dits).toEqual([
      expect.stringMatching(/ouvert sur un autre compte .* « Restaurer mes achats » /),
      expect.stringMatching(/^Cet abonnement est lié à un autre compte/),
    ]);
    expect(refresh).not.toHaveBeenCalled();
  });

  const plusTard = { ok: true, fin: '2026-12-30T10:00:00.000Z', essai: '6,99 € par mois' };

  it('paid after all (a parent, a new card), the app comes back: opened at once', async () => {
    render(<OffrePlus />);
    await waitFor(() => expect(finirAchat).toHaveBeenCalledTimes(1));
    finirAchat.mockResolvedValueOnce(plusTard);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(noterEssai).toHaveBeenCalledWith({ fin: plusTard.fin, prix: plusTard.essai });
    expect(await screen.findByText('Lis et Lead Plus est ouvert')).toBeTruthy();
  });

  describe('free days taken with another phone', () => {
    const PLUS = `x.${btoa(JSON.stringify({ plan: 'plus', sub: 'u1' }))}.x`;
    const ailleurs = { ...plusTard, essai: '' };
    beforeEach(() => {
      memoire.set('token', PLUS);
      finirAchat.mockResolvedValueOnce(ailleurs);
    });

    it('their end is said here too', async () => {
      render(<OffrePlus />);
      expect(await screen.findByText('Lis et Lead Plus est ouvert')).toBeTruthy();
      expect(noterEssai).toHaveBeenCalledWith({ fin: ailleurs.fin, prix: '' });
      expect(document.body.textContent).toContain('Votre essai se termine le 30 décembre.');
      expect(refresh).not.toHaveBeenCalled();
    });

    it('stopped since: not a word', async () => {
      annonce = { le: '', etat: 'actives', arrete: true };
      render(<OffrePlus />);
      await waitFor(() => expect(noterEssai).toHaveBeenCalledTimes(1));
      await act(async () => {});
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('in the guided month, whose own screens say it: no window over them', async () => {
    window.history.replaceState(null, '', '/mois');
    finirAchat.mockResolvedValueOnce(plusTard);
    render(<OffrePlus />);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(noterEssai).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('bought on the account page: the same window says when the trial ends', async () => {
    render(<OffrePlus />);
    act(() => void window.dispatchEvent(new CustomEvent(PLUS_OUVERT, { detail: plusTard })));
    expect(await screen.findByText('Lis et Lead Plus est ouvert')).toBeTruthy();
    expect(noterEssai).toHaveBeenCalledWith({ fin: plusTard.fin, prix: plusTard.essai });
    expect(document.body.textContent).toContain('Votre essai se termine le 30 décembre.');
  });

  const acheter = async () => {
    acheterPlus.mockResolvedValue(plusTard);
    await ouvrir();
    toucher(/^Essayer 7 jours/);
    await screen.findByText('Lis et Lead Plus est ouvert');
  };

  it('the phone was never asked: offers to announce the end, and says it will', async () => {
    annonce = { le: '28 décembre', etat: 'a_proposer' };
    await acheter();
    expect(document.body.textContent).not.toContain('Un rappel viendra');
    toucher('Me prévenir le 28 décembre');
    expect(await screen.findByText(/ Un rappel viendra le 28 décembre\.$/)).toBeTruthy();
    expect(activerRappel).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /^Me prévenir/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Ouvrir le livre' })).toBeTruthy();
  });

  it('refused by the phone: says to note the date', async () => {
    annonce = { le: '28 décembre', etat: 'a_proposer' };
    activerRappel.mockResolvedValueOnce('refusees');
    await acheter();
    toucher('Me prévenir le 28 décembre');
    expect(await screen.findByText(/ Notez la date : votre téléphone bloque/)).toBeTruthy();
    expect(mesures).toContain('notif_refusee');
  });

  it('too late for a reminder: promises none', async () => {
    annonce = { le: '', etat: 'a_proposer' };
    await acheter();
    expect(document.body.textContent).not.toMatch(/rappel|prévenir|Notez/);
  });

  it('the phone says so with that window on screen: it says that Plus is open', async () => {
    await ouvrir();
    finirAchat.mockResolvedValueOnce(plusTard);
    act(() => void window.dispatchEvent(new Event('lel-achat-recu')));
    expect(
      await screen.findByText('Lis et Lead Plus est ouvert', {}, { timeout: 4000 }),
    ).toBeTruthy();
    expect(document.body.textContent).toContain('Votre essai se termine le 30 décembre.');
  });

  it('paid but not checked yet: never says that the payment failed', async () => {
    acheterPlus.mockResolvedValue({ ok: false, raison: 'verification' });
    await ouvrir();
    toucher(/^Essayer 7 jours/);
    expect((await screen.findByRole('alert')).textContent).toMatch(/^Votre achat est bien passé/);
    expect(document.body.textContent).not.toMatch(/échec|échoué/i);
    restaurerPlus.mockResolvedValue({ ok: true, fin: '2027-01-23T10:00:00.000Z' });
    toucher('Restaurer mes achats');
    expect(await screen.findByText('Lis et Lead Plus est ouvert')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Votre essai se termine/);
    expect(noterEssai).not.toHaveBeenCalled();
  });

  it('the store’s window closed: nothing to say, the offer stays', async () => {
    acheterPlus.mockResolvedValue({ ok: false, raison: 'ferme' });
    await ouvrir();
    toucher(/^Essayer 7 jours/);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /^Essayer 7 jours/ })).toHaveProperty(
        'disabled',
        false,
      ),
    );
    expect(screen.queryByRole('alert')).toBeNull();
    toucher('Plus tard');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(mesures).toContain('offre_plus_refusee');
  });

  it('a store that does not answer: says so, and asks again', async () => {
    muette = true;
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'livre', livre: 'La mémoire', id: 'memoire' });
    });
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /^L’App Store ne répond pas pour l’instant/,
    );
    muette = false;
    toucher('Réessayer');
    expect(await screen.findByRole('button', { name: /^Essayer 7 jours/ })).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('the month’s offer', () => {
  const montrer = () =>
    render(
      <Offre
        jour={2}
        formules={formules()}
        enCours={false}
        onAcheter={() => {}}
        onRestaurer={() => {}}
        onReessayer={() => {}}
        onGratuit={() => {}}
      />,
    );

  it('with a trial: dates, the price after it, and its name', () => {
    montrer();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ouvrez les 30 séances.');
    expect(screen.getByRole('button', { name: /^Essayer 7 jours, puis 59,99\s€$/ })).toBeTruthy();
    expect(screen.getByText(/^Votre abonnement commence, sauf si vous/)).toBeTruthy();
    expect(
      screen.getByText(/^Lis et Lead Plus : gratuit jusqu’au .+, puis 59,99\s€ par an, jusqu’à/),
    ).toBeTruthy();
    // The way on without paying is the one button that says « gratuitement ».
    sansGratuit();
    expect(screen.getByRole('button', { name: 'Continuer gratuitement' })).toBeTruthy();
  });

  it('without a trial, no word of one', () => {
    jours = 0;
    joursAn = 0;
    montrer();
    expect(screen.getByRole('button', { name: 'Ouvrir les 30 séances' })).toBeTruthy();
    expect(screen.getByText(/^Lis et Lead Plus : 59,99\s€ par an, jusqu’à ce que/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/gratuit(?!ement)|essa(i|yer)/i);
  });
});
