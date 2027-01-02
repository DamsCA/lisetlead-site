import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A tapped notification starts the app: its page comes before the guided month
// (useMoisDabord.ts, utils/pageDemandee.ts), whichever of the two speaks first.

const replace = vi.fn();
const router = { replace };
vi.mock('@/hooks/useAppRouter', () => ({ useAppRouter: () => router }));
vi.mock('@/libs/ouiread/mois/possible', () => ({ APERCU: false, MOIS_POSSIBLE: true }));
let nouveau = true;
vi.mock('@/utils/moisAppli', () => ({
  lireMois: () => ({ accueil: true }),
  moisEnCours: () => !nouveau,
  noterArrivant: () => {},
  nouveauVenu: () => nouveau,
}));

import { useMoisDabord } from '@/app/library/hooks/useMoisDabord';
import { demanderPage, pageAtteinte, pageDemandee, telephoneInterroge } from '@/utils/pageDemandee';

beforeEach(() => {
  telephoneInterroge(Promise.resolve());
  sessionStorage.clear();
  replace.mockClear();
  nouveau = true;
});
afterEach(() => {
  const page = pageDemandee();
  if (page) pageAtteinte(page.split('?')[0]!);
  vi.useRealTimers();
});

describe('a notification that starts the app', () => {
  it('nothing tapped: the month, as before', async () => {
    renderHook(() => useMoisDabord(true, true, false));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/mois'));
  });

  it.each([true, false])('the challenge, for a newcomer or within the month (%s)', async (n) => {
    nouveau = n;
    demanderPage('/defi?de=notif');
    renderHook(() => useMoisDabord(false, true, false));
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(replace.mock.calls).toEqual([['/defi?de=notif']]);
    // The month keeps its turn, the next time the library opens.
    expect(sessionStorage.getItem('lel-mois-ouvert')).toBeNull();
  });

  it('the phone takes its time to say it: the library waits for it', async () => {
    let dire = () => {};
    telephoneInterroge(
      new Promise<void>((ok) => {
        dire = () => {
          demanderPage('/defi');
          ok();
        };
      }),
    );
    renderHook(() => useMoisDabord(true, true, false));
    await new Promise((ok) => setTimeout(ok, 120));
    expect(replace).not.toHaveBeenCalled();
    dire();
    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(replace.mock.calls).toEqual([['/defi']]);
  });

  it('a phone that never answers does not hold the app', async () => {
    telephoneInterroge(new Promise(() => {}));
    renderHook(() => useMoisDabord(true, true, false));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/mois'), { timeout: 3000 });
  });

  it('the library itself: shown, not left blank', async () => {
    demanderPage('/library');
    const { result } = renderHook(() => useMoisDabord(true, true, false));
    await waitFor(() => expect(result.current).toBe(false));
    expect(replace).not.toHaveBeenCalled();
  });

  it('once there, or long after, it decides nothing any more', () => {
    demanderPage('/defi?de=notif');
    pageAtteinte('/library');
    expect(pageDemandee()).toBe('/defi?de=notif');
    pageAtteinte('/defi');
    expect(pageDemandee()).toBeNull();
    vi.useFakeTimers();
    demanderPage('/defi');
    vi.advanceTimersByTime(16_000);
    expect(pageDemandee()).toBeNull();
  });
});
