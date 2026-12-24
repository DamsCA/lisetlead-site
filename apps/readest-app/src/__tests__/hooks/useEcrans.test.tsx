import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The store apps' screens, renewed without the stores: when the page says that it is up, and
// when it takes the new ones. The native side is tested in src-tauri/src/ecrans.rs.

const invoke = vi.fn();
vi.mock('@tauri-apps/api/core', () => ({ invoke: (commande: string) => invoke(commande) }));

const MINUTE = 60_000;
const reload = vi.fn();
let reponses: Record<string, unknown>;

const charger = async (boutique: string) => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_DIST_CHANNEL', boutique);
  return (await import('@/hooks/useEcrans')).useEcrans;
};

const passer = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const montrer = (etat: 'visible' | 'hidden') => {
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: etat });
  document.dispatchEvent(new Event('visibilitychange'));
};

const demandes = () => invoke.mock.calls.map(([commande]) => commande);

beforeEach(() => {
  vi.useFakeTimers();
  invoke.mockReset().mockImplementation(async (commande: string) => {
    const reponse = reponses[commande];
    if (reponse instanceof Error) throw reponse;
    return reponse instanceof Promise ? reponse : (reponse ?? null);
  });
  reload.mockReset();
  reponses = { ecrans_chercher: false, ecrans_appliquer: false };
  const memoire = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (cle: string) => memoire.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => memoire.set(cle, valeur),
  });
  document.body.innerHTML = '';
  vi.stubGlobal('location', { pathname: '/library', reload });
  delete (window as { __LEL_ECRANS_OK?: boolean }).__LEL_ECRANS_OK;
  montrer('visible');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('useEcrans', () => {
  it('does nothing on the site', async () => {
    const useEcrans = await charger('');
    const { result } = renderHook(() => useEcrans(true));
    expect(result.current).toBe(true);
    await passer(5 * MINUTE);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('says that the page is up, once the reader has started', async () => {
    localStorage.setItem('lel-ecrans-vus', '1');
    const useEcrans = await charger('appstore');
    const { result, rerender } = renderHook(({ demarre }) => useEcrans(demarre), {
      initialProps: { demarre: false },
    });
    await passer(0);
    expect(result.current).toBe(true);
    await passer(MINUTE);
    expect(demandes()).not.toContain('ecrans_confirmer');
    rerender({ demarre: true });
    await passer(2000);
    expect(demandes()).toContain('ecrans_confirmer');
    expect((window as { __LEL_ECRANS_OK?: boolean }).__LEL_ECRANS_OK).toBe(true);
  });

  it('does not vouch for a page that broke', async () => {
    localStorage.setItem('lel-ecrans-vus', '1');
    document.body.innerHTML = '<div data-lel-oops></div>';
    const useEcrans = await charger('playstore');
    renderHook(() => useEcrans(true));
    await passer(MINUTE);
    expect(demandes()).not.toContain('ecrans_confirmer');
  });

  it('shows a newcomer the newest screens at once', async () => {
    reponses = { ecrans_chercher: true, ecrans_appliquer: true };
    const useEcrans = await charger('playstore');
    const { result } = renderHook(() => useEcrans(true));
    expect(result.current).toBe(false);
    await passer(0);
    expect(reload).toHaveBeenCalledOnce();
    expect(result.current).toBe(false);
  });

  it.each([
    ['nothing is new', false],
    ['there is no network', new Error('offline')],
  ])('goes on at once when %s', async (_quand, reponse) => {
    reponses['ecrans_chercher'] = reponse;
    const useEcrans = await charger('playstore');
    const { result } = renderHook(() => useEcrans(true));
    await passer(0);
    expect(result.current).toBe(true);
    expect(reload).not.toHaveBeenCalled();
  });

  it('never keeps a newcomer waiting more than four seconds, and only once', async () => {
    reponses['ecrans_chercher'] = new Promise(() => {});
    const useEcrans = await charger('playstore');
    const premiere = renderHook(() => useEcrans(true));
    await passer(3900);
    expect(premiere.result.current).toBe(false);
    await passer(100);
    expect(premiere.result.current).toBe(true);
    premiere.unmount();
    const deuxieme = renderHook(() => useEcrans(true));
    await passer(0);
    expect(deuxieme.result.current).toBe(true);
  });

  describe('back after a while', () => {
    const revenir = async (absence: number, avant?: () => void) => {
      localStorage.setItem('lel-ecrans-vus', '1');
      reponses = { ecrans_chercher: true, ecrans_appliquer: true };
      const useEcrans = await charger('appstore');
      renderHook(() => useEcrans(true));
      await passer(0);
      await passer(3000); // The page has said that it is up.
      invoke.mockClear();
      montrer('hidden');
      await passer(absence);
      montrer('visible');
      avant?.();
      await passer(3000);
    };

    it.each(['/', '/library'])('takes the screens that were waiting, at %s', async (pathname) => {
      await revenir(21 * MINUTE, () => vi.stubGlobal('location', { pathname, reload }));
      expect(reload).toHaveBeenCalledOnce();
    });

    it('only looks for new ones after a short absence', async () => {
      await revenir(5 * MINUTE);
      expect(demandes()).toEqual(['ecrans_chercher']);
      expect(reload).not.toHaveBeenCalled();
    });

    it.each([
      ['the reader is doing something', () => window.dispatchEvent(new Event('pointerdown'))],
      ['a book is open', () => vi.stubGlobal('location', { pathname: '/reader', reload })],
      [
        'a window is open',
        () => {
          document.body.innerHTML = '<div aria-modal="true"></div>';
        },
      ],
    ])('leaves the page alone when %s', async (_quand, avant) => {
      await revenir(21 * MINUTE, avant);
      expect(demandes()).toEqual(['ecrans_chercher']);
      expect(reload).not.toHaveBeenCalled();
    });
  });
});
