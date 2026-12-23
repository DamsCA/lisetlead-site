import { beforeEach, describe, expect, it, vi } from 'vitest';

// One phone, two reasons to be reminded (utils/rappelAppli.ts, utils/moisRappel.ts):
// the challenge's 19:00, and the guided month's hour. Never one that nobody asked
// for, never a screen that says « on » for nothing, and the end of a free trial is
// announced whatever else is off.

type Prevu = { at: string; title: string; always?: boolean };
const telephone = { enabled: false, prevus: [] as Prevu[] };
vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: () => true,
  isWebAppPlatform: () => false,
  ourApiUrl: (c: string) => c,
}));
vi.mock('@/utils/access', () => ({
  getAccessToken: async () => 'jeton',
  getSubscriptionPlan: (t: string) => t,
}));
vi.mock('@/libs/ouiread/mois/possible', () => ({ APERCU: false, MOIS_POSSIBLE: true }));
vi.mock('@/utils/supabase', () => ({ supabase: {} }));
vi.mock('@/utils/rappelNatif', () => ({
  readingReminderState: async () => ({
    enabled: telephone.enabled,
    permission: 'granted',
    opened: false,
  }),
  requestReadingReminderPermission: async () => ({ permission: 'granted' }),
  setReadingReminders: async (r: { enabled: boolean; reminders: Prevu[] }) => {
    telephone.enabled = r.enabled;
    telephone.prevus = r.reminders;
  },
}));

import { MOIS } from '@/libs/ouiread/mois/mois';
import { type EtatMois, etatVide } from '@/libs/ouiread/mois/progression';
import {
  activerNotifications,
  couperNotifications,
  etatNotifications,
} from '@/utils/notifications';
import {
  activerRappel,
  rafraichirRappel,
  reprendreRappel,
  suspendreRappel,
} from '@/utils/rappelAppli';

const memoire = new Map<string, string>();
const poser = (x: Partial<EtatMois>) =>
  memoire.set('lel-mois', JSON.stringify({ ...etatVide(MOIS.id), faits, ...x }));
const faits = { 1: '2026-12-22' };
const essai = { fin: '2026-12-28T12:00:00Z', prix: '6,99 € par mois' };
const heures = () => new Set(telephone.prevus.map((r) => r.at.slice(11)));
const FIN = 'Votre essai se termine le 28 décembre';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-23T08:00:00') });
  memoire.clear();
  memoire.set('token', 'plus');
  Object.assign(telephone, { enabled: false, prevus: [] });
  vi.stubGlobal('localStorage', {
    getItem: (c: string) => memoire.get(c) ?? null,
    setItem: (c: string, v: string) => void memoire.set(c, v),
    removeItem: (c: string) => void memoire.delete(c),
  });
});

describe('the challenge’s reminder and the guided month', () => {
  it('a reader who has the first keeps it when they begin the second', async () => {
    await activerNotifications();
    expect(heures()).toEqual(new Set(['19:00']));
    poser({});
    await rafraichirRappel();
    expect(heures()).toEqual(new Set(['19:00']));
    expect(await etatNotifications()).toBe('actives');
  });

  it('kept also by who had it before the month existed', async () => {
    telephone.enabled = true;
    await rafraichirRappel();
    poser({});
    await rafraichirRappel();
    expect(heures()).toEqual(new Set(['19:00']));
  });

  it('the hour chosen in the month takes its place: one a day', async () => {
    await activerNotifications();
    poser({ heure: '21:00' });
    await activerRappel();
    expect(heures()).toEqual(new Set(['21:00']));
    expect(new Set(telephone.prevus.map((r) => r.at.slice(0, 10))).size).toBe(
      telephone.prevus.length,
    );
  });

  it('« Seulement avant la fin de l’essai » brings that, and nothing after it', async () => {
    poser({ essai });
    await activerRappel();
    expect(telephone.prevus.map((r) => r.title)).toEqual([FIN]);
    // The switch for the daily reminder does not say « on » for that alone.
    expect(await etatNotifications()).toBe('a_proposer');
    vi.setSystemTime(new Date('2026-12-29T08:00:00'));
    await rafraichirRappel();
    expect(telephone.prevus).toEqual([]);
  });

  it('turned on during a trial, comes each day, and leaves its day to the warning', async () => {
    poser({ essai });
    await activerRappel();
    expect(await activerNotifications()).toBe('actives');
    expect(await etatNotifications()).toBe('actives');
    const jour = (r: Prevu) => r.at.slice(0, 10);
    expect(telephone.prevus.filter((r) => r.title === FIN).map(jour)).toEqual(['2026-12-26']);
    expect(telephone.prevus.filter((r) => jour(r) === '2026-12-26')).toHaveLength(1);
    expect(telephone.prevus).toHaveLength(7);
    expect([...telephone.prevus].map(jour)).toEqual([...telephone.prevus].map(jour).sort());
  });

  it('turned off, nothing is left but the end of a trial', async () => {
    poser({ heure: '21:00', essai });
    await activerRappel();
    expect(await etatNotifications()).toBe('actives');
    expect(await couperNotifications()).toBe(true);
    expect(telephone.prevus.map((r) => r.title)).toEqual([FIN]);
    expect(await etatNotifications()).toBe('a_proposer');
    // And it stays so at each opening.
    await rafraichirRappel();
    expect(telephone.prevus.map((r) => r.title)).toEqual([FIN]);
  });

  it('the next month does not bring back a challenge’s reminder nobody asked for', async () => {
    poser({ heure: '21:00' });
    await activerRappel();
    expect(memoire.has('lel-rappel-defi')).toBe(false);
    poser({ id: 'un-mois-passe', heure: '21:00' });
    await rafraichirRappel();
    expect(memoire.has('lel-rappel-defi')).toBe(false);
    expect(heures()).toEqual(new Set(['21:00']));
  });

  it('signed out, the trial still goes on in the store: its end is announced', async () => {
    poser({ heure: '21:00', essai });
    await activerRappel();
    await suspendreRappel();
    await rafraichirRappel();
    expect(telephone.prevus.map((r) => r.title)).toEqual([FIN]);
    await reprendreRappel();
    expect(telephone.prevus.length).toBeGreaterThan(1);
  });
});
