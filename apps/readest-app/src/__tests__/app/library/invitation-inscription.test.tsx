import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The window that welcomes a visitor (libs/ouiread/fenetreAccueil.ts) and what the library
// does with it: sign in, start the tour, open it again.

const useAuthMock = vi.fn();
vi.mock('@/context/AuthContext', () => ({ useAuth: () => useAuthMock() }));
vi.mock('@/services/environment', () => ({ isWebAppPlatform: () => true }));
vi.mock('@/services/features', () => ({
  AUTH_OAUTH_PROVIDERS: ['google', 'apple'],
  GOOGLE_WEB_CLIENT_ID: 'client',
}));
const google = vi.fn(async (_apres: string) => {});
const apple = vi.fn(async (_apres: string) => {});
vi.mock('@/app/auth/utils/googleWeb', () => ({ startGoogleSignIn: (n: string) => google(n) }));
vi.mock('@/app/auth/utils/appleWeb', () => ({ startAppleSignIn: (n: string) => apple(n) }));

import InvitationInscription from '@/app/library/components/InvitationInscription';
import {
  type FinTutoriel,
  INVITATION_FERMEE,
  noterTutorielOuvert,
  TUTORIEL_FERME,
} from '@/app/library/utils/tutoriel';
import { scriptDePage } from '@/libs/ouiread/fenetreAccueil';

const memoire = () => {
  const cles = new Map<string, string>();
  return {
    getItem: (k: string) => cles.get(k) ?? null,
    setItem: (k: string, v: string) => void cles.set(k, String(v)),
    removeItem: (k: string) => void cles.delete(k),
    key: (i: number) => [...cles.keys()][i] ?? null,
    get length() {
      return cles.size;
    },
  };
};

const evenements: string[] = [];
const fermetures = vi.fn();
const hote = () => document.querySelector('lel-accueil');
const toucher = (choix: string) =>
  act(() => hote()!.shadowRoot!.querySelector<HTMLElement>(choix)!.click());
const passer = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** The library, reached without a reload: the window's script did not come with the page. */
const naviguer = async () => {
  const vue = render(<InvitationInscription />);
  await act(() => vi.dynamicImportSettled());
  return vue;
};
/** The script that comes with the page's HTML, run before the site is there. */
const arriver = () => new Function(scriptDePage())();
const finTutoriel = (fin: Partial<FinTutoriel>) =>
  act(() => {
    const detail = { inscription: false, cadeauVu: false, ailleurs: false, ...fin };
    window.dispatchEvent(new CustomEvent<FinTutoriel>(TUTORIEL_FERME, { detail }));
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', memoire());
  vi.stubGlobal('sessionStorage', memoire());
  window.__lelEnvoyer = (e) => void evenements.push(e);
  window.addEventListener(INVITATION_FERMEE, fermetures);
  useAuthMock.mockReturnValue({ user: null });
});

afterEach(() => {
  cleanup();
  window.removeEventListener(INVITATION_FERMEE, fermetures);
  hote()?.remove();
  delete window.__lelAccueil;
  noterTutorielOuvert(false);
  evenements.length = 0;
  vi.clearAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('InvitationInscription', () => {
  it('takes over the window that came with the page, and shows the library behind it', () => {
    arriver();
    const fenetre = hote();
    expect(fenetre!.className).toBe('ordinateur attend');
    render(<InvitationInscription />);
    passer(5000);
    expect(hote()).toBe(fenetre);
    expect(fenetre!.className).toBe('ordinateur');
    expect(evenements).toEqual(['vue', 'invitation_vue']);
  });

  it('signs in with a tap made before the site was there, once', () => {
    arriver();
    hote()!.shadowRoot!.querySelector<HTMLElement>('[data-geste="google"]')!.click();
    expect(google).not.toHaveBeenCalled();
    const { rerender } = render(<InvitationInscription />);
    rerender(<InvitationInscription />);
    expect(google).toHaveBeenCalledExactlyOnceWith('/library');
    toucher('[data-geste="apple"]');
    expect(apple).toHaveBeenCalledExactlyOnceWith('/library');
  });

  it('after a navigation without a reload, opens the window by itself', async () => {
    await naviguer();
    expect(hote()).toBe(null);
    passer(1499);
    expect(hote()).toBe(null);
    passer(1);
    expect(hote()!.className).toBe('ordinateur');
    // The page itself was counted by the site.
    expect(evenements).toEqual(['invitation_vue']);
  });

  it('« Plus tard » brings the tour, and nothing comes back in this visit', () => {
    arriver();
    render(<InvitationInscription />);
    toucher('.plus-tard');
    expect(fermetures).toHaveBeenCalledTimes(1);
    passer(10_000);
    expect(hote()).toBe(null);
    expect(evenements.at(-1)).toBe('invitation_fermee');
  });

  it('closed before the library was there, stays closed: the tour opens by itself', () => {
    arriver();
    hote()!.shadowRoot!.querySelector<HTMLElement>('.croix')!.click();
    expect(sessionStorage.getItem(INVITATION_FERMEE)).toBe('1');
    expect(hote()).not.toBe(null);
    render(<InvitationInscription />);
    passer(10_000);
    expect(hote()).toBe(null);
  });

  it('opens again at once from the tour’s « Recevoir mes livres »', () => {
    arriver();
    render(<InvitationInscription />);
    toucher('.plus-tard');
    passer(400);
    finTutoriel({ inscription: true, cadeauVu: true });
    expect(hote()!.className).toBe('ordinateur');
    toucher('.plus-tard');
    expect(fermetures).toHaveBeenCalledTimes(2);
  });

  it('left before the window’s script is there, opens nothing', async () => {
    render(<InvitationInscription />).unmount();
    await act(() => vi.dynamicImportSettled());
    passer(5000);
    expect(hote()).toBe(null);
    expect(evenements).toEqual([]);
  });

  it('waits while the tour is on screen, and after a tour that showed the gift', async () => {
    noterTutorielOuvert(true);
    await naviguer();
    passer(5000);
    expect(hote()).toBe(null);
    noterTutorielOuvert(false);
    finTutoriel({});
    passer(1500);
    expect(hote()).not.toBe(null);
    toucher('.plus-tard');
    sessionStorage.setItem(INVITATION_FERMEE, '');
    finTutoriel({ cadeauVu: true });
    passer(5000);
    expect(hote()).toBe(null);
    expect(sessionStorage.getItem(INVITATION_FERMEE)).toBe('1');
  });

  it('is never there for a signed-in reader, and goes when one signs in', () => {
    arriver();
    const { rerender } = render(<InvitationInscription />);
    useAuthMock.mockReturnValue({ user: { id: 'u1' } });
    rerender(<InvitationInscription />);
    passer(5000);
    expect(hote()).toBe(null);
    // Not closed by the visitor: no tour of the visitor's own.
    expect(fermetures).not.toHaveBeenCalled();
  });

  it('goes with the library', () => {
    arriver();
    render(<InvitationInscription />).unmount();
    passer(400);
    expect(hote()).toBe(null);
  });
});
