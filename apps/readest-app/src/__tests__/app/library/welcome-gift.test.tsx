import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let compte: { id: string } | null = { id: 'u1' };
let visite = false;
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: compte }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (t: string) => t }));
vi.mock('@/app/library/utils/tutoriel', () => ({
  TUTORIEL_FERME: 'tuto-ferme',
  PSEUDO_CHOISI: 'pseudo',
  pseudoEnAttente: () => false,
  tutorielOuvert: () => visite,
  tutorielAMontrer: () => false,
}));

import WelcomeGift from '@/app/library/components/WelcomeGift';
import { cadeauAOuvrir } from '@/utils/livresOfferts';
import { WELCOME_GIFT_EVENT } from '@/libs/sync';

beforeEach(() => {
  vi.useFakeTimers();
  compte = { id: 'u1' };
  visite = false;
  sessionStorage.clear();
  localStorage.setItem('lel-cadeau-a-ouvrir', JSON.stringify({ compte: 'u1', hash: 'h1' }));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
});

// Given while the reader was in the guided month (utils/livresOfferts.ts).
describe('the gift given before the library was opened', () => {
  it('is unwrapped there, once, and opens its book', () => {
    const ouvre = vi.fn();
    const { unmount } = render(<WelcomeGift onDiscover={ouvre} />);
    expect(screen.getByRole('dialog')).toBeTruthy();
    for (let i = 0; i < 4; i++) act(() => void vi.advanceTimersByTime(5000));
    const boutons = screen.getAllByRole('button');
    fireEvent.click(boutons[boutons.length - 1]!);
    expect(ouvre).toHaveBeenCalledWith('h1');
    unmount();
    render(<WelcomeGift onDiscover={ouvre} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('waits for the end of the tour', () => {
    visite = true;
    render(<WelcomeGift />);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(cadeauAOuvrir('u1')).toBe('h1');
    visite = false;
    act(() => void window.dispatchEvent(new CustomEvent('tuto-ferme', { detail: {} })));
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(sessionStorage.getItem(WELCOME_GIFT_EVENT)).toBe('h1');
  });

  it("is not another account's", () => {
    compte = { id: 'u2' };
    render(<WelcomeGift />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
