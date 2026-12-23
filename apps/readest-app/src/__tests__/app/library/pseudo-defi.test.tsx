import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PseudoDefi from '@/app/library/components/PseudoDefi';
import { PSEUDO_CHOISI, pseudoEnAttente } from '@/app/library/utils/tutoriel';

// The pseudo asked right after a sign-up (owner's ask, 29 Nov 2026), before the
// welcome tour and the gift.

const useAuthMock = vi.fn();
vi.mock('@/context/AuthContext', () => ({ useAuth: () => useAuthMock() }));
vi.mock('@/services/environment', () => ({
  isWebAppPlatform: () => true,
  ourApiUrl: (chemin: string) => chemin,
}));
vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));
const mesures: string[] = [];
vi.mock('@/utils/mesure', () => ({ mesurer: (e: string) => mesures.push(e) }));

type Reponse = { status: number; body: unknown };
let reponses: Reponse[] = [];
const envois: Array<{ url: string; body?: string }> = [];

beforeEach(() => {
  mesures.length = 0;
  envois.length = 0;
  reponses = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      envois.push({ url, body: init?.body as string | undefined });
      const r = reponses.shift() ?? { status: 200, body: {} };
      return new Response(JSON.stringify(r.body), { status: r.status });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  useAuthMock.mockReset();
});

const nouveauCompte = { id: 'u1', user_metadata: { full_name: 'Marie Dupont' } };

describe('PseudoDefi', () => {
  it('asks a new account for its pseudo, suggests the first name, and holds the tour', async () => {
    useAuthMock.mockReturnValue({ user: nouveauCompte });
    reponses = [{ status: 200, body: { pseudo: null } }];
    render(<PseudoDefi />);
    expect(pseudoEnAttente()).toBe(true);
    const champ = (await screen.findByLabelText('Pseudo')) as HTMLInputElement;
    expect(champ.value).toBe('Marie');
    expect(screen.getByText('Votre pseudo pour le défi lecture')).toBeTruthy();
    expect(mesures).toContain('pseudo_vu');
    expect(pseudoEnAttente()).toBe(true);
  });

  it('saves the pseudo, then lets the tour and the gift go on', async () => {
    useAuthMock.mockReturnValue({ user: { ...nouveauCompte, id: 'u2' } });
    reponses = [
      { status: 200, body: { pseudo: null } },
      { status: 200, body: { pseudo: 'LectriceDu974' } },
    ];
    const suite = vi.fn();
    window.addEventListener(PSEUDO_CHOISI, suite);
    render(<PseudoDefi />);
    const champ = await screen.findByLabelText('Pseudo');
    fireEvent.change(champ, { target: { value: 'LectriceDu974' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'C’est mon pseudo' }));
    });
    await waitFor(() => expect(suite).toHaveBeenCalled());
    expect(JSON.parse(envois[1]!.body!)).toEqual({ pseudo: 'LectriceDu974' });
    expect(pseudoEnAttente()).toBe(false);
    expect(screen.queryByText('Votre pseudo pour le défi lecture')).toBeNull();
    expect(mesures).toContain('pseudo_choisi');
    window.removeEventListener(PSEUDO_CHOISI, suite);
  });

  it('says so when the pseudo is taken, and stays open', async () => {
    useAuthMock.mockReturnValue({ user: { ...nouveauCompte, id: 'u3' } });
    reponses = [
      { status: 200, body: { pseudo: null } },
      { status: 409, body: { error: 'PSEUDO_TAKEN' } },
    ];
    render(<PseudoDefi />);
    await screen.findByLabelText('Pseudo');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'C’est mon pseudo' }));
    });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('déjà pris');
    expect(pseudoEnAttente()).toBe(true);
  });

  it('an account that already has a pseudo sees nothing, and the tour goes on', async () => {
    useAuthMock.mockReturnValue({ user: { ...nouveauCompte, id: 'u4' } });
    reponses = [{ status: 200, body: { pseudo: 'Damien' } }];
    const suite = vi.fn();
    window.addEventListener(PSEUDO_CHOISI, suite);
    render(<PseudoDefi />);
    await waitFor(() => expect(suite).toHaveBeenCalled());
    expect(screen.queryByText('Votre pseudo pour le défi lecture')).toBeNull();
    expect(pseudoEnAttente()).toBe(false);
    window.removeEventListener(PSEUDO_CHOISI, suite);
  });

  it('the news box starts unticked; ticked, the consent is saved with the pseudo', async () => {
    useAuthMock.mockReturnValue({ user: { ...nouveauCompte, id: 'u5' } });
    reponses = [
      { status: 200, body: { pseudo: null } },
      { status: 200, body: { pseudo: 'Marie' } },
      { status: 200, body: { oui: true } },
    ];
    render(<PseudoDefi />);
    const champ = await screen.findByLabelText('Pseudo');
    expect(champ).toBeTruthy();
    const caseNouvelles = screen.getByRole('checkbox') as HTMLInputElement;
    expect(caseNouvelles.checked).toBe(false);
    fireEvent.click(caseNouvelles);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'C’est mon pseudo' }));
    });
    await waitFor(() => expect(envois.some((e) => e.url === '/api/nouvelles')).toBe(true));
    const accord = envois.find((e) => e.url === '/api/nouvelles')!;
    expect(JSON.parse(accord.body!)).toEqual({ oui: true });
    expect(mesures).toContain('nouvelles_oui');
  });

  it('unticked, no consent is sent', async () => {
    useAuthMock.mockReturnValue({ user: { ...nouveauCompte, id: 'u6' } });
    reponses = [
      { status: 200, body: { pseudo: null } },
      { status: 200, body: { pseudo: 'Marie' } },
    ];
    render(<PseudoDefi />);
    await screen.findByLabelText('Pseudo');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'C’est mon pseudo' }));
    });
    await waitFor(() => expect(screen.queryByText('Votre pseudo pour le défi lecture')).toBeNull());
    expect(envois.some((e) => e.url === '/api/nouvelles')).toBe(false);
    expect(mesures).not.toContain('nouvelles_oui');
  });
});
