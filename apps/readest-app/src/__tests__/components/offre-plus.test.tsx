import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The Plus window at the moment of value (owner's plan, 29 Nov 2026).

const useAuthMock = vi.fn();
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => useAuthMock() }));
vi.mock('@/services/environment', () => ({
  isWebAppPlatform: () => true,
  getAPIBaseUrl: () => '/api',
}));
vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));
const mesures: string[] = [];
vi.mock('@/utils/mesure', () => ({ mesurer: (e: string) => mesures.push(e) }));
const paiement = vi.fn(async (_id: string) => ({ url: 'https://checkout.stripe.com/x' }));
const redirection = vi.fn(async (_url?: string) => {});
vi.mock('@/libs/payment/stripe/client', () => ({
  fetchStripePlans: async () => [
    { plan: 'plus', interval: 'year', price: 5999, currency: 'eur', productId: 'price_an' },
    { plan: 'plus', interval: 'month', price: 699, currency: 'eur', productId: 'price_mois' },
  ],
  createStripeCheckoutSession: (id: string) => paiement(id),
  redirectToStripeCheckout: (url?: string) => redirection(url),
}));

let prixUnite: { montant: number; devise: string } | null = null;
const achat = vi.fn(async (_id: string) => true);
vi.mock('@/libs/ouiread/catalogueClient', () => ({
  prixLivreUnite: async () => prixUnite,
  acheterLivre: (id: string) => achat(id),
}));

import OffrePlus from '@/components/OffrePlus';
import { offrirPlus, peutOffrirPlus, prenomVoix } from '@/utils/offrePlus';

let essai = true;
const memoire = new Map<string, string>();
const stockage = {
  getItem: (k: string) => memoire.get(k) ?? null,
  setItem: (k: string, v: string) => void memoire.set(k, String(v)),
  removeItem: (k: string) => void memoire.delete(k),
  clear: () => memoire.clear(),
};
beforeEach(() => {
  memoire.clear();
  vi.stubGlobal('localStorage', stockage);
  mesures.length = 0;
  essai = true;
  prixUnite = null;
  achat.mockClear();
  paiement.mockClear();
  redirection.mockClear();
  useAuthMock.mockReturnValue({ user: { id: 'u1' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify({ essai, finEssai: null }), { status: 200 })),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('offrirPlus', () => {
  it('opens once a day for the same reason, always for a book', () => {
    const vu = vi.fn();
    window.addEventListener('lel-offre-plus', vu);
    expect(offrirPlus({ raison: 'voix' })).toBe(true);
    expect(peutOffrirPlus('voix')).toBe(false);
    expect(offrirPlus({ raison: 'voix' })).toBe(false);
    expect(offrirPlus({ raison: 'traduction' })).toBe(true);
    expect(offrirPlus({ raison: 'livre', livre: 'A' })).toBe(true);
    expect(offrirPlus({ raison: 'livre', livre: 'B' })).toBe(true);
    expect(vu).toHaveBeenCalledTimes(4);
    window.removeEventListener('lel-offre-plus', vu);
  });

  it('keeps only the first name of a voice', () => {
    expect(prenomVoix('Claire (voix premium)')).toBe('Claire');
    expect(prenomVoix(undefined)).toBeUndefined();
  });
});

describe('OffrePlus', () => {
  it('a first subscriber is offered 7 free days, with the price after them', async () => {
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'voix', voix: 'Claire' });
    });
    expect(screen.getByText('Continuer l’écoute avec Claire ?')).toBeTruthy();
    const oui = await screen.findByRole('button', { name: 'Essayer Plus gratuitement 7 jours' });
    expect(screen.getByText(/Gratuit pendant 7 jours, puis 6,99\s€ par mois/)).toBeTruthy();
    expect(screen.getByText(/59,99\s€, soit 5\s€ par mois/)).toBeTruthy();
    expect(mesures).toContain('offre_plus_vue');
    await act(async () => {
      fireEvent.click(oui);
    });
    expect(paiement).toHaveBeenCalledWith('price_mois');
    expect(redirection).toHaveBeenCalledWith('https://checkout.stripe.com/x');
    expect(mesures).toContain('offre_plus_choisie');
  });

  it('a former subscriber is offered Plus without a trial', async () => {
    essai = false;
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'traduction' });
    });
    expect(screen.getByText('Continuer en traduction IA ?')).toBeTruthy();
    // While the offer is still loading, the (disabled) button already reads
    // « Passer à Plus », so waiting for that label returned before the load and
    // the price was only there if the load beat the next line (flaky under the
    // full suite's load). The price line appears only once the offer is loaded.
    expect(await screen.findByText(/^6,99\s€ par mois, résiliable à tout moment\.$/)).toBeTruthy();
    const oui = screen.getByRole('button', { name: 'Passer à Plus' }) as HTMLButtonElement;
    expect(oui.disabled).toBe(false);
    expect(screen.queryByText(/Gratuit pendant/)).toBeNull();
  });

  it('the reader goes on for free with one tap', async () => {
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'livre', livre: 'The Science of Getting Rich' });
    });
    expect(screen.getByText('Lire « The Science of Getting Rich »')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Plus tard' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(mesures).toContain('offre_plus_refusee');
    expect(paiement).not.toHaveBeenCalled();
  });

  it('a book can be bought on its own, under Plus, once a price is set', async () => {
    prixUnite = { montant: 299, devise: 'eur' };
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'livre', livre: 'Le Fonceur', id: 'le-fonceur' });
    });
    const seul = await screen.findByRole('button', {
      name: /^Acheter seulement ce livre : 2,99\s€$/,
    });
    // Plus stays the first offer.
    expect(screen.getByRole('button', { name: 'Essayer Plus gratuitement 7 jours' })).toBeTruthy();
    expect(mesures).toContain('livre_achat_vu');
    await act(async () => {
      fireEvent.click(seul);
    });
    expect(achat).toHaveBeenCalledWith('le-fonceur');
    expect(mesures).toContain('livre_achat_choisi');
    expect(paiement).not.toHaveBeenCalled();
  });

  it('no single-book offer while no price is set, nor for another reason', async () => {
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'livre', livre: 'Le Fonceur', id: 'le-fonceur' });
    });
    await screen.findByRole('button', { name: 'Essayer Plus gratuitement 7 jours' });
    expect(screen.queryByRole('button', { name: /Acheter seulement/ })).toBeNull();
    cleanup();
    prixUnite = { montant: 299, devise: 'eur' };
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'voix', voix: 'Claire' });
    });
    await screen.findByRole('button', { name: 'Essayer Plus gratuitement 7 jours' });
    expect(screen.queryByRole('button', { name: /Acheter seulement/ })).toBeNull();
  });

  it('never opens for a visitor without an account', () => {
    useAuthMock.mockReturnValue({ user: null });
    render(<OffrePlus />);
    act(() => {
      offrirPlus({ raison: 'voix' });
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
