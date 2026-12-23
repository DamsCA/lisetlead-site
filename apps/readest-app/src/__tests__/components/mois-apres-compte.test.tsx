import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The month's screen just after the reader made an account, or found theirs: what
// they had asked for before goes on, and nothing else is ever bought. Then the hour
// of the reminder, and who gets the month at each opening.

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

const routeur = { push: vi.fn(), replace: vi.fn() };
vi.mock('@/hooks/useAppRouter', () => ({ useAppRouter: () => routeur }));
let token: string | null = 'jeton';
const refresh = vi.fn(async () => {});
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ token, refresh }) }));
let appService: { isAndroidApp: boolean } | null = null;
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService }) }));
vi.mock('@/hooks/useAppUrlIngress', () => ({ useAppUrlIngress: () => {} }));
vi.mock('@/hooks/useOpenWithBooks', () => ({ useOpenWithBooks: () => {} }));
vi.mock('@/hooks/useOpenAnnotationLink', () => ({ useOpenAnnotationLink: () => {} }));
vi.mock('@/hooks/useOpenShareLink', () => ({ useOpenShareLink: () => {} }));
vi.mock('@/hooks/useClipUrlIngress', () => ({ useClipUrlIngress: () => {} }));
vi.mock('@/components/Toast', () => ({ Toast: () => null }));
vi.mock('@/store/deviceStore', () => ({
  useDeviceControlStore: () => ({
    acquireBackKeyInterception: () => {},
    releaseBackKeyInterception: () => {},
  }),
}));
vi.mock('@/utils/mesure', () => ({ mesurer: () => {} }));
const activerRappel = vi.fn(async () => 'actives');
let rappel = 'actives';
vi.mock('@/utils/rappelAppli', () => ({
  activerRappel: () => activerRappel(),
  etatRappel: async () => rappel,
  replanifierRappel: async () => {},
}));
const dits: string[] = [];
/** The phone's Back key, as the app hears it. */
const touches = new Set<(e: { detail: { keyName: string } }) => boolean>();
const touche = (keyName: string) => [...touches].at(-1)?.({ detail: { keyName } });
vi.mock('@/utils/event', () => ({
  eventDispatcher: {
    dispatch: (_: string, d: { message: string }) => void dits.push(d.message),
    on: () => {},
    off: () => {},
    onSync: (_: string, f: never) => void touches.add(f),
    offSync: (_: string, f: never) => void touches.delete(f),
  },
}));
vi.mock('@/utils/supabase', () => ({
  supabase: { auth: { getUser: async () => ({ data: { user: null } }) } },
}));

const acheterPlus = vi.fn();
const restaurerPlus = vi.fn();
vi.mock('@/libs/payment/iap/boutiqueAppli', async (original) => ({
  ...(await original<typeof import('@/libs/payment/iap/boutiqueAppli')>()),
  chargerFormules: async () => ({
    mois: { id: 'mensuel', prix: 699, devise: 'EUR', essaiJours: 7 },
    an: { id: 'annuel', prix: 5999, devise: 'EUR', essaiJours: 7 },
  }),
  acheterPlus: (...a: unknown[]) => acheterPlus(...a),
  restaurerPlus: () => restaurerPlus(),
}));

import Mois from '@/app/mois/Mois';
import { etatVide } from '@/libs/ouiread/mois/progression';
import { MOIS } from '@/libs/ouiread/mois/mois';
import { achatEnAttente, garderMois, lireMois, noterAchat, noterArrivant } from '@/utils/moisAppli';
import { RAPPEL_DU_MOIS } from '@/utils/rappelNatif';

const dansJours = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const PLUS = `x.${btoa(JSON.stringify({ plan: 'plus', sub: 'u1' }))}.x`;

beforeEach(() => {
  memoire.clear();
  dits.length = 0;
  token = 'jeton';
  rappel = 'actives';
  appService = null;
  touches.clear();
  noterArrivant(false);
  vi.clearAllMocks();
  garderMois({ ...etatVide(MOIS.id), accueil: true, faits: { 1: '2026-12-22' } });
});
afterEach(cleanup);

describe('the month, just after the account', () => {
  it('asked for without an account, « Restaurer mes achats » is kept as it is', async () => {
    token = null;
    render(<Mois />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la suite' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Restaurer mes achats' }));
    expect(routeur.push).toHaveBeenCalledWith('/auth?redirect=/mois');
    expect(achatEnAttente()).toBe('restaurer');
    expect(restaurerPlus).not.toHaveBeenCalled();
  });

  it('« Restaurer mes achats » restores, and buys nothing', async () => {
    noterAchat('restaurer');
    restaurerPlus.mockResolvedValue({ ok: true, fin: dansJours(300) });
    render(<Mois />);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(restaurerPlus).toHaveBeenCalledTimes(1);
    expect(acheterPlus).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /^Me prévenir chaque jour/ })).toBeTruthy();
    // Nothing free was taken: no end of a trial to warn about.
    expect(lireMois()!.essai).toBeNull();
    expect(achatEnAttente()).toBeNull();
  });

  it('nothing to restore: says so, and the offer stays', async () => {
    noterAchat('restaurer');
    restaurerPlus.mockResolvedValue({ ok: false, raison: 'aucun' });
    render(<Mois />);
    await waitFor(() => expect(dits).toEqual(['Aucun abonnement en cours n’a été trouvé.']));
    expect(screen.getByRole('button', { name: /^Essayer 7 jours, puis/ })).toBeTruthy();
    expect(acheterPlus).not.toHaveBeenCalled();
  });

  it('a store that does not answer is not « no subscription »', async () => {
    noterAchat('restaurer');
    restaurerPlus.mockRejectedValue(new Error('Restore failed'));
    render(<Mois />);
    await waitFor(() => expect(dits).toHaveLength(1));
    expect(dits[0]).toMatch(/^La boutique ne répond pas/);
  });

  it('the plan chosen before the account goes on, and its trial’s end is noted', async () => {
    noterAchat('an');
    const fin = dansJours(7);
    acheterPlus.mockImplementation(async (_: string, essai: string) => ({ ok: true, fin, essai }));
    render(<Mois />);
    await waitFor(() => expect(lireMois()!.essai).not.toBeNull());
    expect(acheterPlus).toHaveBeenCalledWith(
      'annuel',
      expect.stringMatching(/^59,99\s€ par an$/),
      7,
    );
    expect(lireMois()!.essai).toEqual({ fin, prix: expect.stringMatching(/^59,99\s€ par an$/) });
    expect(restaurerPlus).not.toHaveBeenCalled();
  });

  it('a restore never erases the end of a trial under way', async () => {
    const essai = { fin: dansJours(5), prix: '59,99 € par an' };
    garderMois({ ...lireMois()!, essai });
    noterAchat('restaurer');
    restaurerPlus.mockResolvedValue({ ok: true, fin: essai.fin });
    render(<Mois />);
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(lireMois()!.essai).toEqual(essai);
  });
});

describe('the end of a trial, promised to be announced', () => {
  const essai = { fin: dansJours(6), prix: '59,99 € par an' };
  const heure = () => screen.findByRole('button', { name: 'Seulement avant la fin de l’essai' });
  beforeEach(() => void (token = PLUS));

  it('paid, and Plus is not open yet: never says that the sessions are', async () => {
    token = 'jeton';
    garderMois({ ...lireMois()!, essai });
    rappel = 'a_proposer';
    render(<Mois />);
    expect(await screen.findByText(/séance sur 30/)).toBeTruthy();
    expect(screen.queryByText(/sont ouvertes/)).toBeNull();
  });

  it('the app was closed before an hour was chosen: asked again at the next opening', async () => {
    garderMois({ ...lireMois()!, essai });
    rappel = 'a_proposer';
    render(<Mois />);
    fireEvent.click(await heure());
    await waitFor(() => expect(activerRappel).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/séance sur 30/)).toBeTruthy();
  });

  it('not asked again once the phone reminds, nor when the trial was stopped', async () => {
    garderMois({ ...lireMois()!, essai });
    render(<Mois />);
    expect(await screen.findByText(/séance sur 30/)).toBeTruthy();
    cleanup();
    garderMois({ ...lireMois()!, essai: { ...essai, arrete: true } });
    rappel = 'a_proposer';
    render(<Mois />);
    expect(await screen.findByText(/séance sur 30/)).toBeTruthy();
    expect(activerRappel).not.toHaveBeenCalled();
  });

  it('the phone’s Back key chooses no hour, and keeps that one', async () => {
    appService = { isAndroidApp: true };
    garderMois({ ...lireMois()!, essai });
    rappel = 'a_proposer';
    render(<Mois />);
    await heure();
    expect(touche('Back')).toBe(true);
    await waitFor(() => expect(activerRappel).toHaveBeenCalledTimes(1));
    expect(lireMois()!.heure).toBeNull();
  });
});

describe('a tap on the announcement of a trial’s end', () => {
  const fin = /^Votre essai se termine le /;
  const toucher = () => act(() => void window.dispatchEvent(new Event(RAPPEL_DU_MOIS)));

  it('shows that end, with the button that stops it, on a page left open for days', async () => {
    token = PLUS;
    garderMois({ ...lireMois()!, essai: { fin: dansJours(6), prix: '59,99 € par an' } });
    render(<Mois />);
    expect(await screen.findByText(/séance sur 30/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: fin })).toBeNull();
    vi.useFakeTimers({ now: Date.now() + 4 * 86_400_000, toFake: ['Date'] });
    toucher();
    expect(screen.getByRole('heading', { name: fin })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Arrêter dans l’App Store' })).toBeTruthy();
    // Seen: the app does not say it again.
    expect(lireMois()!.essai!.dit).toBeTruthy();
    vi.useRealTimers();
  });

  it('shows it from the first minute when the app speaks of it', async () => {
    token = PLUS;
    const le = (jour: number, h: number) => new Date(2026, 11, jour, h);
    garderMois({ ...lireMois()!, essai: { fin: le(30, 15).toISOString(), prix: '' } });
    vi.useFakeTimers({ now: le(26, 23), toFake: ['Date'] });
    render(<Mois />);
    expect(await screen.findByText(/séance sur 30/)).toBeTruthy();
    expect(screen.queryByRole('heading', { name: fin })).toBeNull();
    cleanup();
    vi.setSystemTime(le(27, 0));
    render(<Mois />);
    expect(await screen.findByRole('heading', { name: fin })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Arrêter dans l’App Store' })).toBeTruthy();
    // Taken with another phone: no price is known here.
    expect(screen.getByText(/votre abonnement commence ce jour-là\./)).toBeTruthy();
    vi.useRealTimers();
  });

  it('leads there also a reader who began no session', async () => {
    token = PLUS;
    garderMois({ ...etatVide(MOIS.id), essai: { fin: dansJours(2), prix: '6,99 € par mois' } });
    render(<Mois />);
    expect(await screen.findByRole('heading', { name: fin })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Écouter, \d+ minutes$/ })).toBeTruthy();
  });
});

describe('Plus opens while its offer is on screen (a parent, or a bank, agreed)', () => {
  it('goes on as after any purchase', async () => {
    const { rerender } = render(<Mois />);
    fireEvent.click(await screen.findByRole('button', { name: 'Ouvrir la suite' }));
    expect(await screen.findByRole('button', { name: /^Essayer 7 jours, puis/ })).toBeTruthy();
    token = `x.${btoa(JSON.stringify({ plan: 'plus', sub: 'u1' }))}.x`;
    rerender(<Mois />);
    expect(await screen.findByRole('button', { name: /^Me prévenir chaque jour/ })).toBeTruthy();
  });
});

describe('the month at each opening', () => {
  const repondre = async () => {
    memoire.delete('lel-mois');
    render(<Mois />);
    fireEvent.click(await screen.findByRole('button', { name: /^Je n’ai pas le temps/ }));
  };

  it('is for who came in through it', async () => {
    noterArrivant(true);
    await repondre();
    expect(lireMois()!.accueil).toBe(true);
  });

  it('is not for a reader who came from their library to try it', async () => {
    await repondre();
    expect(lireMois()!.accueil).toBe(false);
  });
});
