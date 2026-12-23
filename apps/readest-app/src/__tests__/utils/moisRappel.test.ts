import { beforeEach, describe, expect, it, vi } from 'vitest';

// Which reminders a phone gets (utils/moisRappel.ts): the guided month's, none, or
// null for the usual ones.

vi.mock('@/libs/ouiread/mois/possible', () => ({ APERCU: false, MOIS_POSSIBLE: true }));
vi.mock('@/utils/supabase', () => ({ supabase: {} }));

import { MOIS } from '@/libs/ouiread/mois/mois';
import { type EtatMois, etatVide } from '@/libs/ouiread/mois/progression';
import { lireMois } from '@/utils/moisAppli';
import { rappelsDuMois } from '@/utils/moisRappel';

const memoire = new Map<string, string>();
const jeton = (plan: string) => `x.${btoa(JSON.stringify({ plan, sub: 'u1' }))}.x`;
const poser = (x: Partial<EtatMois>, plan = 'plus') => {
  memoire.set('lel-mois', JSON.stringify({ ...etatVide(MOIS.id), ...x }));
  memoire.set('token', jeton(plan));
};
const dansJours = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const faits = { 1: '2026-01-01' };

beforeEach(() => {
  memoire.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoire.get(k) ?? null,
    setItem: (k: string, v: string) => void memoire.set(k, String(v)),
    removeItem: (k: string) => void memoire.delete(k),
  });
});

describe('the reminders of a phone', () => {
  it('leaves the usual ones to who has no month', () => {
    expect(rappelsDuMois()).toBeNull();
    poser({ heure: '21:00' });
    expect(rappelsDuMois()).toBeNull();
  });

  it('speaks of the next session at the hour chosen', () => {
    poser({ faits, heure: '21:00' });
    const r = rappelsDuMois()!;
    expect(r.length).toBeGreaterThan(0);
    expect(r[0]!.title).toMatch(/^Séance 2 : /);
  });

  it('« Sans rappel » means none for who came by the month, the challenge’s for the others', () => {
    poser({ faits, accueil: true });
    expect(rappelsDuMois()).toEqual([]);
    poser({ faits, accueil: false });
    expect(rappelsDuMois()).toBeNull();
  });

  it('says nothing of closed sessions once Plus is over', () => {
    poser({ faits, heure: '21:00', accueil: true }, 'free');
    expect(rappelsDuMois()).toEqual([]);
    poser({ faits, heure: '21:00', accueil: false }, 'free');
    expect(rappelsDuMois()).toBeNull();
  });

  it('warns before the trial’s end even without an hour, and forgets a trial that is over', () => {
    poser({ faits, essai: { fin: dansJours(4), prix: '6,99 € par mois' } });
    expect(rappelsDuMois()!.map((x) => x.title)).toEqual(['Votre essai se termine dans 2 jours']);
    poser({ faits, heure: '21:00', essai: { fin: dansJours(-1), prix: '6,99 € par mois' } });
    expect(rappelsDuMois()!.every((x) => !x.title.includes('essai'))).toBe(true);
    expect(lireMois()!.essai).toBeNull();
  });
});
