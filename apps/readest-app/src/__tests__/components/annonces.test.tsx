import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNONCES, annoncesDuJour } from '@/libs/ouiread/annonces';

// The news behind the bell (components/Annonces.tsx, libs/ouiread/annonces.ts).

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/utils/mesure', () => ({ mesurer: vi.fn() }));
vi.mock('@/utils/signaler', () => ({ signalerProbleme: vi.fn() }));
const { BoutonAnnonces } = await import('@/components/Annonces');

describe('the news behind the bell', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-02T12:00:00Z') });
    localStorage.clear();
    push.mockClear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('never uses an id twice', () => {
    expect(new Set(ANNONCES.map((a) => a.id)).size).toBe(ANNONCES.length);
  });

  it('carries its dot until it is opened, and opens the challenge in the app itself', () => {
    render(<BoutonAnnonces className='' />);
    fireEvent.click(screen.getByLabelText('Nouvelles de Lis et Lead (nouveau)'));
    expect(screen.getByText('Bonne année 2027 🎉')).toBeTruthy();
    fireEvent.click(screen.getByText('Je m’inscris'));
    expect(push).toHaveBeenCalledWith('/defi');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText('Nouvelles de Lis et Lead')).toBeTruthy();
  });

  it('stops asking to sign up before the 8th once the 8th has come', () => {
    const ids = (jour: string) => annoncesDuJour(jour).map((a) => a.id);
    expect(ids('2027-01-07')).toContain('2027-01-02-defi');
    expect(ids('2027-01-08')).not.toContain('2027-01-02-defi');
    expect(ids('2027-01-08')).toContain('2027-01-02-bonne-annee');
  });
});
