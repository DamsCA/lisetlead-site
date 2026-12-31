import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The story of the results opens by itself in the library, once, for those who took
// part, in the first days of the month, when nothing else is on screen.

let token = 0;
let moi: object | null = {};
const appels = vi.fn();
vi.mock('next/dynamic', () => ({
  default: () =>
    function Story({ onFermer }: { onFermer: () => void }) {
      return (
        <div role='dialog' aria-label='story'>
          <button type='button' onClick={onFermer}>
            Fermer
          </button>
        </div>
      );
    },
}));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'a' } }) }));
vi.mock('@/utils/access', () => ({ getAccessToken: async () => `jeton-${token}` }));
vi.mock('@/utils/mesure', () => ({ mesurer: vi.fn() }));

import BilanDefi, { BulleDuBilan } from '@/app/library/components/BilanDefi';
import { noterPseudoEnAttente } from '@/app/library/utils/tutoriel';

const arriver = async () => {
  render(
    <>
      <BulleDuBilan />
      <BilanDefi onLire={vi.fn()} onLivre={vi.fn()} />
    </>,
  );
  await act(() => vi.advanceTimersByTimeAsync(0));
  await act(() => vi.advanceTimersByTimeAsync(1500));
};
const story = () => screen.queryByRole('dialog', { name: 'story' });

beforeEach(() => {
  token++;
  moi = {};
  localStorage.clear();
  noterPseudoEnAttente(false);
  vi.useFakeTimers({ now: new Date('2027-01-02T08:00:00Z') });
  appels.mockReset().mockImplementation(async () => ({
    ok: true,
    json: async () => ({
      ouvert: true,
      enTete: true,
      manche: { id: '2026-12', titre: 'Le défi lecture de décembre' },
      moi,
    }),
  }));
  vi.stubGlobal('fetch', appels);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('BilanDefi', () => {
  it('opens by itself once, then only from its bubble', async () => {
    await arriver();
    expect(story()).not.toBeNull();
    // The story and its bubble: one request.
    expect(appels).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(story()).toBeNull();
    cleanup();

    await arriver();
    expect(story()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Le podium de décembre/ }));
    expect(story()).not.toBeNull();
  });

  it('leaves somebody who did not take part alone: only the bubble', async () => {
    moi = null;
    await arriver();
    expect(story()).toBeNull();
    expect(screen.getByRole('button', { name: /Voyez qui a le plus lu/ })).toBeTruthy();
  });

  it('waits for the window already there', async () => {
    noterPseudoEnAttente(true);
    await arriver();
    expect(story()).toBeNull();
    noterPseudoEnAttente(false);
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(story()).not.toBeNull();
  });

  it('asks nothing after the first week', async () => {
    vi.setSystemTime(new Date('2027-01-08T08:00:00Z'));
    await arriver();
    expect(appels).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /Le podium/ })).toBeNull();
  });
});
