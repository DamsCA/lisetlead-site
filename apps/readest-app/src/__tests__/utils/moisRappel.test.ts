import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// What the guided month has to say on a phone (utils/moisRappel.ts), and whether it
// takes the place of the challenge's reminder.

vi.hoisted(() => {
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] = 'appstore';
});
vi.mock('@/libs/ouiread/mois/possible', () => ({ APERCU: false, MOIS_POSSIBLE: true }));
vi.mock('@/utils/supabase', () => ({ supabase: {} }));
/** This phone's store, and our server about another one. */
const seraRenouvele = vi.fn();
const ailleursAussi = vi.fn();
vi.mock('@/libs/payment/iap/boutiqueAppli', () => ({
  seraRenouvele: () => seraRenouvele(),
  seraRenouveleAilleurs: () => ailleursAussi(),
}));

import { MOIS } from '@/libs/ouiread/mois/mois';
import { type EtatMois, etatVide } from '@/libs/ouiread/mois/progression';
import { lireMois, moisMontre, relireEssai } from '@/utils/moisAppli';
import {
  finADire,
  noterEssai,
  noterFinDite,
  oublierHeure,
  pageDuRappel,
  rappelEssai,
  rappelsDuMois,
} from '@/utils/moisRappel';

const memoire = new Map<string, string>();
const jeton = (plan: string) => `x.${btoa(JSON.stringify({ plan, sub: 'u1' }))}.x`;
const poser = (x: Partial<EtatMois>, plan = 'plus') => {
  memoire.set('lel-mois', JSON.stringify({ ...etatVide(MOIS.id), ...x }));
  memoire.set('token', jeton(plan));
};
const dansJours = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const faits = { 1: '2026-01-01' };
const FIN = expect.stringMatching(/^Votre essai se termine le \d+(er)? \S+$/);

afterEach(() => void vi.useRealTimers());
beforeEach(() => {
  memoire.clear();
  seraRenouvele.mockResolvedValue(null);
  ailleursAussi.mockReset().mockResolvedValue(null);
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
    expect(r.rappels[0]).toMatchObject({ title: FIN, always: true });
    expect(rappelEssai()).toEqual(r.rappels);
  });

  it('keeps that warning when the daily reminder is turned off', () => {
    poser({ faits, heure: '21:00', essai: { fin: dansJours(4), prix: '6,99 € par mois' } });
    expect(titres()!.length).toBeGreaterThan(1);
    oublierHeure();
    expect(lireMois()!.heure).toBeNull();
    expect(titres()).toEqual([FIN]);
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

// Once its hour is past, the phone's notification may never have been seen: wiped by
// an opening of the app, or never shown (the app opened just then, the phone off).
describe('the end of a trial, said by the app itself', () => {
  const le = (jour: number, h: number) => new Date(2026, 11, jour, h);
  const essai = { fin: le(30, 15).toISOString(), prix: '59,99 € par an' };
  const quand = () => rappelEssai().map((r) => r.at);
  const dire = {
    jour: '30 décembre',
    suite: 'Si vous ne l’avez pas arrêté, votre abonnement commence ce jour-là : 59,99 € par an.',
  };

  it('from the hour of the warning on, until the reader sees it', () => {
    vi.useFakeTimers({ now: le(28, 9) });
    poser({ faits, essai });
    expect(finADire(true)).toBeNull();
    expect(quand()).toEqual(['2026-12-28T10:00']);
    vi.setSystemTime(le(28, 12));
    expect(finADire(true)).toEqual(dire);
    // Closed without a look: the phone says it the next day.
    expect(quand()).toEqual(['2026-12-29T10:00']);
    vi.setSystemTime(le(29, 20));
    expect(finADire(true)).toEqual(dire);
    noterFinDite();
    expect(finADire(true)).toBeNull();
    expect(quand()).toEqual([]);
  });

  it('seen the day before, the warning still comes on its day', () => {
    vi.useFakeTimers({ now: le(27, 18) });
    poser({ faits, essai });
    noterFinDite();
    expect(quand()).toEqual(['2026-12-28T10:00']);
    vi.setSystemTime(le(28, 11));
    expect(finADire(true)).toEqual(dire);
  });

  it('where the phone may not say it: at the first opening from the day before, once', () => {
    vi.useFakeTimers({ now: le(26, 20) });
    poser({ faits, essai });
    expect(finADire(false)).toBeNull();
    expect(pageDuRappel()).toBe('/defi');
    vi.setSystemTime(le(27, 8));
    expect(finADire(true)).toBeNull();
    expect(finADire(false)).toEqual(dire);
    // « Continuer ou arrêter » leads to the month, which shows the button by then.
    expect(pageDuRappel()).toBe('/mois');
    noterFinDite();
    vi.setSystemTime(le(28, 12));
    expect(finADire(false)).toBeNull();
    // First opened two days before, early.
    vi.setSystemTime(le(28, 8));
    poser({ faits, essai });
    expect(finADire(false)).toEqual(dire);
  });

  it('an iPhone does not say it when it is too late to pay nothing', () => {
    vi.useFakeTimers({ now: le(28, 12) });
    poser({ faits, essai: { ...essai, fin: le(30, 9).toISOString() } });
    expect(quand()).toEqual([]);
  });

  it('nothing to say once it is stopped, or over', () => {
    vi.useFakeTimers({ now: le(28, 12) });
    poser({ faits, essai: { ...essai, arrete: true } });
    expect(finADire(true)).toBeNull();
    poser({ faits, essai });
    vi.setSystemTime(le(30, 16));
    expect(finADire(true)).toBeNull();
  });

  it('also for a trial taken elsewhere, by a reader who began no month', () => {
    vi.useFakeTimers({ now: le(23, 15) });
    void noterEssai(essai);
    expect(rappelsDuMois()).toEqual({
      quotidien: false,
      rappels: [expect.objectContaining({ at: '2026-12-28T10:00', title: FIN })],
      annonce: '2026-12-28',
    });
    expect(pageDuRappel()).toBe('/defi');
    vi.setSystemTime(le(28, 10));
    expect(pageDuRappel()).toBe('/mois');
  });

  it('taken with another phone: said without a price, or with the one noted here', async () => {
    vi.useFakeTimers({ now: le(23, 15) });
    expect(await noterEssai({ ...essai, prix: '' })).toMatchObject({ le: '28 décembre' });
    const sansPrix = 'Si vous ne l’avez pas arrêté, votre abonnement commence ce jour-là.';
    expect(rappelEssai()[0]!.body).toMatch(new RegExp(`^${sansPrix} Pour l’arrêter`));
    vi.setSystemTime(le(28, 12));
    expect(finADire(true)!.suite).toBe(sansPrix);
    vi.setSystemTime(le(23, 16));
    await noterEssai(essai);
    await noterEssai({ ...essai, prix: '' });
    expect(lireMois()!.essai).toEqual(essai);
  });

  it('taken with another phone, and stopped since: nothing is announced', async () => {
    vi.useFakeTimers({ now: le(23, 15) });
    seraRenouvele.mockResolvedValue(false);
    expect(await noterEssai({ ...essai, prix: '' })).toMatchObject({ le: '', arrete: true });
    expect(quand()).toEqual([]);
  });

  it('begun here, stopped, then its end confirmed: it stays stopped', async () => {
    vi.useFakeTimers({ now: le(23, 15) });
    expect(await noterEssai(essai)).toMatchObject({ le: '28 décembre' });
    // Stopped in the store, which the app hears of at its next opening.
    seraRenouvele.mockResolvedValue(false);
    await relireEssai();
    const confirme = { ...essai, fin: le(30, 15).toISOString() };
    for (const boutique of [false, null]) {
      seraRenouvele.mockResolvedValue(boutique);
      expect(await noterEssai(confirme)).toMatchObject({ le: '', arrete: true });
      expect(quand()).toEqual([]);
    }
    expect(lireMois()!.essai!.fin).toBe(confirme.fin);
    // Taken up again there.
    seraRenouvele.mockResolvedValue(true);
    expect(await noterEssai(confirme)).toMatchObject({ le: '28 décembre' });
  });

  it('a store that keeps silent is not waited for: the end is announced', async () => {
    vi.useFakeTimers({ now: le(23, 15) });
    seraRenouvele.mockReturnValue(new Promise(() => {}));
    const attente = noterEssai(essai);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await attente).toMatchObject({ le: '28 décembre' });
  });

  it('none after all: nothing is announced any more', async () => {
    vi.useFakeTimers({ now: le(23, 15) });
    await noterEssai(essai);
    expect(await noterEssai(null)).toMatchObject({ le: '' });
    expect(rappelsDuMois()).toBeNull();
  });

  it('outlives the month: the next one begins with the hour, and that end', () => {
    vi.useFakeTimers({ now: le(27, 9) });
    poser({ id: 'un-mois-passe', faits, reprise: { jour: 2, unite: 0, s: 3 }, essai });
    expect(lireMois()).toMatchObject({ id: MOIS.id, faits: {}, reprise: null, essai });
    expect(quand()).toEqual(['2026-12-28T10:00']);
  });
});

describe('a trial stopped in the store', () => {
  const essai = { fin: dansJours(4), prix: '6,99 € par mois' };

  it('is no longer said to end with a payment; the sessions go on until its end', async () => {
    poser({ faits, heure: '21:00', essai });
    expect(titres()).toEqual(expect.arrayContaining([FIN]));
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
    expect(titres()).toEqual([FIN]);
  });

  it('changes nothing when the store does not say, and asks nothing without a trial', async () => {
    poser({ faits, essai });
    seraRenouvele.mockResolvedValue(null);
    expect(await relireEssai()).toBe(false);
    seraRenouvele.mockRejectedValue(new Error('no store'));
    expect(await relireEssai()).toBe(false);
    expect(titres()).toEqual([FIN]);
    seraRenouvele.mockClear();
    poser({ faits, heure: '21:00' });
    expect(await relireEssai()).toBe(false);
    expect(seraRenouvele).not.toHaveBeenCalled();
  });
});

// One pays with the phone's store account; the other signs in there now and then.
describe('two readers on the same phone', () => {
  const le = (jour: number, h: number) => new Date(2026, 11, jour, h);
  const connecter = (id: string) => memoire.set('user', JSON.stringify({ id }));
  const ici = { fin: le(30, 15).toISOString(), prix: '59,99 € par an' };
  const ailleurs = { fin: le(27, 15).toISOString(), prix: '', chez: 'android' as const };
  const quand = () => rappelEssai().map((r) => r.at);
  beforeEach(async () => {
    vi.useFakeTimers({ now: le(23, 15) });
    connecter('a');
    await noterEssai(ici);
    connecter('b');
  });

  it('the trial of the second, taken elsewhere, never hides the end of the first’s', async () => {
    expect(await noterEssai(ailleurs)).toMatchObject({ le: '' });
    expect(lireMois()!.essai).toEqual({ ...ici, de: 'a' });
    expect(quand()).toEqual(['2026-12-28T10:00']);
  });

  it('once the first stopped theirs, the second’s is announced here too', async () => {
    seraRenouvele.mockResolvedValue(false);
    await relireEssai();
    expect(quand()).toEqual([]);
    expect(await noterEssai(ailleurs)).toMatchObject({ le: '25 décembre' });
    expect(lireMois()!.essai).toEqual({ ...ailleurs, de: 'b' });
  });

  it('« vous ne paierez rien » is only for the one who stopped it', async () => {
    seraRenouvele.mockResolvedValue(false);
    await relireEssai();
    expect(moisMontre()!.essai).toBeNull();
    connecter('a');
    expect(moisMontre()!.essai).toEqual({ ...ici, de: 'a', arrete: true });
  });

  it('its last days are shown to whoever holds the phone', () => {
    expect(moisMontre()!.essai).toBeNull();
    vi.setSystemTime(le(28, 11));
    expect(moisMontre()!.essai).toEqual({ ...ici, de: 'a' });
  });
});

describe('a trial taken with another phone', () => {
  const connecter = (id: string) => memoire.set('user', JSON.stringify({ id }));
  const ailleurs = { fin: dansJours(5), prix: '', chez: 'android' as const };
  beforeEach(() => connecter('u1'));

  it('is never said to be stopped by this phone’s store, which has another one', async () => {
    seraRenouvele.mockClear();
    seraRenouvele.mockResolvedValue(false);
    expect((await noterEssai(ailleurs)).arrete).toBeUndefined();
    expect(await relireEssai()).toBe(false);
    expect(seraRenouvele).not.toHaveBeenCalled();
    expect(rappelEssai()).toHaveLength(1);
  });

  it('stopped there since: our server says so, and nothing is announced any more', async () => {
    await noterEssai(ailleurs);
    // Our server has just said it, with the trial.
    expect(ailleursAussi).not.toHaveBeenCalled();
    expect(await relireEssai()).toBe(false);
    ailleursAussi.mockResolvedValue(false);
    expect(await relireEssai()).toBe(true);
    expect(lireMois()!.essai).toMatchObject({ arrete: true, chez: 'android' });
    expect(rappelEssai()).toEqual([]);
    ailleursAussi.mockResolvedValue(true);
    expect(await relireEssai()).toBe(true);
    expect(rappelEssai()).toHaveLength(1);
  });

  it('is not asked about in another reader’s name', async () => {
    await noterEssai(ailleurs);
    connecter('u2');
    ailleursAussi.mockResolvedValue(false);
    expect(await relireEssai()).toBe(false);
    expect(ailleursAussi).not.toHaveBeenCalled();
    expect(rappelEssai()).toHaveLength(1);
  });

  it('found in this phone’s store after all, is stopped with it, whatever comes after', async () => {
    await noterEssai(ailleurs);
    const { fin } = ailleurs;
    await noterEssai({ fin, prix: '6,99 € par mois' });
    expect(lireMois()!.essai).toEqual({ fin, prix: '6,99 € par mois', de: 'u1' });
    await noterEssai(ailleurs);
    expect(lireMois()!.essai).toEqual({ fin, prix: '6,99 € par mois', de: 'u1' });
    seraRenouvele.mockResolvedValue(false);
    expect(await relireEssai()).toBe(true);
  });
});
