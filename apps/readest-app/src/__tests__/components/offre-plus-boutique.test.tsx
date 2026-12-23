import { act, cleanup, render, screen } from '@testing-library/react';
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

vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/services/environment', () => ({
  isWebAppPlatform: () => false,
  getAPIBaseUrl: () => '/api',
}));
vi.mock('@/utils/mesure', () => ({ mesurer: () => {} }));
vi.mock('@/utils/open', () => ({ openExternalUrl: () => {} }));
let jours = 7;
const formules = () => ({
  mois: { id: 'mensuel', prix: 699, devise: 'EUR', essaiJours: jours },
  an: { id: 'annuel', prix: 5999, devise: 'EUR', essaiJours: jours },
});
vi.mock('@/libs/payment/iap/boutiqueAppli', () => ({
  STORE_APP: true,
  NOM_BOUTIQUE: 'l’App Store',
  chargerFormules: async () => formules(),
}));

import { Offre } from '@/app/mois/Offre';
import OffrePlus from '@/components/OffrePlus';
import { offrirPlus, peutOffrirPlus } from '@/utils/offrePlus';

beforeEach(() => {
  memoire.clear();
  jours = 7;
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
    await ouvrir();
    expect(screen.getByRole('button', { name: 'Passer à Plus' })).toBeTruthy();
    expect(screen.getByText(/^6,99\s€ par mois, jusqu’à ce que vous l’arrêtiez dans/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/gratuit|essa(i|yer)/i);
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
    montrer();
    expect(screen.getByRole('button', { name: 'Ouvrir les 30 séances' })).toBeTruthy();
    expect(screen.getByText(/^Lis et Lead Plus : 59,99\s€ par an, jusqu’à ce que/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/gratuit(?!ement)|essa(i|yer)/i);
  });
});
