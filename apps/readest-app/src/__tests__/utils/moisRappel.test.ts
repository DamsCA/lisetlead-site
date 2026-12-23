import { beforeEach, describe, expect, it, vi } from 'vitest';

// What the guided month has to say on a phone (utils/moisRappel.ts), and whether it
// takes the place of the challenge's reminder.

vi.mock('@/libs/ouiread/mois/possible', () => ({ APERCU: false, MOIS_POSSIBLE: true }));
vi.mock('@/utils/supabase', () => ({ supabase: {} }));
const seraRenouvele = vi.fn();
vi.mock('@/libs/payment/iap/boutiqueAppli', () => ({ seraRenouvele: () => seraRenouvele() }));

import { MOIS } from '@/libs/ouiread/mois/mois';
import { type EtatMois, etatVide } from '@/libs/ouiread/mois/progression';
import { lireMois, relireEssai } from '@/utils/moisAppli';
import { oublierHeure, pageDuRappel, rappelEssai, rappelsDuMois } from '@/utils/moisRappel';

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

const RIEN = { quotidien: false, rappels: [] };
const titres = () => rappelsDuMois()?.rappels.map((x) => x.title);

describe('the reminders of a phone', () => {
  it('has nothing to say without a month', () => {
    expect(rappelsDuMois()).toBeNull();
    poser({});
    expect(rappelsDuMois()).toBeNull();
    expect(rappelEssai()).toEqual([]);
    expect(pageDuRappel()).toBe('/defi');
  });

  it('speaks of the next session at the hour chosen, instead of the challenge', () => {
    poser({ faits, heure: '21:00' });
    const r = rappelsDuMois()!;
    expect(r.quotidien).toBe(true);
    expect(r.rappels[0]!.title).toMatch(/^Séance 2 : /);
    expect(pageDuRappel()).toBe('/mois');
  });

  it('« Sans rappel » means none of its own, for everybody', () => {
    poser({ faits, accueil: true });
    expect(rappelsDuMois()).toEqual(RIEN);
    poser({ faits, accueil: false });
    expect(rappelsDuMois()).toEqual(RIEN);
    expect(pageDuRappel()).toBe('/defi');
  });

  it('says nothing of closed sessions once Plus is over, nor of a book that is read', () => {
    poser({ faits, heure: '21:00' }, 'free');
    expect(rappelsDuMois()).toEqual(RIEN);
    const lu = Object.fromEntries(MOIS.seances.map((s) => [s.jour, '2026-01-01']));
    poser({ faits: lu, heure: '21:00' });
    expect(rappelsDuMois()).toEqual(RIEN);
  });

  it('warns before the trial’s end even without an hour, and even while the app is in use', () => {
    poser({ faits, essai: { fin: dansJours(4), prix: '6,99 € par mois' } });
    const r = rappelsDuMois()!;
    expect(r.quotidien).toBe(false);
    expect(r.rappels).toHaveLength(1);
    expect(r.rappels[0]).toMatchObject({
      title: 'Votre essai se termine dans 2 jours',
      always: true,
    });
    expect(rappelEssai()).toEqual(r.rappels);
  });

  it('keeps that warning when the daily reminder is turned off', () => {
    poser({ faits, heure: '21:00', essai: { fin: dansJours(4), prix: '6,99 € par mois' } });
    expect(titres()!.length).toBeGreaterThan(1);
    oublierHeure();
    expect(lireMois()!.heure).toBeNull();
    expect(titres()).toEqual(['Votre essai se termine dans 2 jours']);
  });

  it('leads to the month in the last days of a trial, whatever was tapped', () => {
    poser({ faits, essai: { fin: dansJours(2), prix: '6,99 € par mois' } });
    expect(pageDuRappel()).toBe('/mois');
    poser({ faits, essai: { fin: dansJours(6), prix: '6,99 € par mois' } });
    expect(pageDuRappel()).toBe('/defi');
  });

  it('forgets a trial that is over', () => {
    poser({ faits, heure: '21:00', essai: { fin: dansJours(-1), prix: '6,99 € par mois' } });
    expect(titres()!.every((x) => !x.includes('essai'))).toBe(true);
    expect(lireMois()!.essai).toBeNull();
  });
});

describe('a trial stopped in the store', () => {
  const essai = { fin: dansJours(4), prix: '6,99 € par mois' };

  it('is no longer said to end with a payment; the sessions go on until its end', async () => {
    poser({ faits, heure: '21:00', essai });
    expect(titres()).toContain('Votre essai se termine dans 2 jours');
    seraRenouvele.mockResolvedValue(false);
    expect(await relireEssai()).toBe(true);
    expect(lireMois()!.essai).toEqual({ ...essai, arrete: true });
    expect(titres()!.length).toBeGreaterThan(0);
    expect(titres()!.every((t) => !t.includes('essai'))).toBe(true);
    expect(await relireEssai()).toBe(false);
  });

  it('has nothing more to say to who chose no hour', async () => {
    seraRenouvele.mockResolvedValue(false);
    poser({ faits, essai });
    await relireEssai();
    expect(rappelsDuMois()).toEqual(RIEN);
  });

  it('taken up again, is said again', async () => {
    poser({ faits, essai: { ...essai, arrete: true } });
    seraRenouvele.mockResolvedValue(true);
    expect(await relireEssai()).toBe(true);
    expect(titres()).toEqual(['Votre essai se termine dans 2 jours']);
  });

  it('changes nothing when the store does not say, and asks nothing without a trial', async () => {
    poser({ faits, essai });
    seraRenouvele.mockResolvedValue(null);
    expect(await relireEssai()).toBe(false);
    seraRenouvele.mockRejectedValue(new Error('no store'));
    expect(await relireEssai()).toBe(false);
    expect(titres()).toEqual(['Votre essai se termine dans 2 jours']);
    seraRenouvele.mockClear();
    poser({ faits, heure: '21:00' });
    expect(await relireEssai()).toBe(false);
    expect(seraRenouvele).not.toHaveBeenCalled();
  });
});
