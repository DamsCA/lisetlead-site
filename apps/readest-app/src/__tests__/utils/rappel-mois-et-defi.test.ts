import { beforeEach, describe, expect, it, vi } from 'vitest';

// One phone, two reasons to be reminded (utils/rappelAppli.ts, utils/moisRappel.ts):
// the challenge's 19:00, and the guided month's hour. Never one that nobody asked
// for, never a screen that says « on » for nothing, and the end of a free trial is
// announced whatever else is off.

type Prevu = { at: string; title: string; always?: boolean };
const telephone = { enabled: false, permission: 'granted', prevus: [] as Prevu[] };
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
/** Whether the store will renew the subscription; null when it does not say. */
let seraRenouvele: () => Promise<boolean | null>;
vi.mock('@/libs/payment/iap/boutiqueAppli', () => ({ seraRenouvele: () => seraRenouvele() }));
vi.mock('@/utils/rappelNatif', () => ({
  readingReminderState: async () => ({
    enabled: telephone.enabled,
    permission: telephone.permission,
    opened: false,
  }),
  requestReadingReminderPermission: async () => {
    if (telephone.permission === 'prompt') telephone.permission = 'granted';
    return { permission: telephone.permission };
  },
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
import { noterEssai } from '@/utils/moisRappel';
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
  Object.assign(telephone, { enabled: false, permission: 'granted', prevus: [] });
  seraRenouvele = async () => null;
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

  it('a trial longer than the days planned: its warning is among them all the same', async () => {
    await activerNotifications();
    poser({ essai: { ...essai, fin: '2027-01-22T12:00:00Z' } });
    await rafraichirRappel();
    expect(telephone.prevus).toHaveLength(7);
    expect(telephone.prevus.filter((r) => r.always)).toEqual([telephone.prevus.at(-1)]);
    expect(telephone.prevus.at(-1)!.at).toBe('2027-01-20T10:00');
  });

  it('that day stays without the challenge’s, also once the warning is past', async () => {
    await activerNotifications();
    poser({ essai });
    vi.setSystemTime(new Date('2026-12-26T12:00:00'));
    await rafraichirRappel();
    const jours = telephone.prevus.map((r) => r.at.slice(0, 10));
    expect(jours).not.toContain('2026-12-26');
    expect(new Set(jours).size).toBe(jours.length);
    expect(heures()).toContain('19:00');
  });

  const jours = () => telephone.prevus.map((r) => r.at.slice(0, 10));
  const a = (jour: number, h: number) => vi.setSystemTime(new Date(2026, 11, jour, h));

  it('nor once the trial was stopped, after a tap on that warning', async () => {
    await activerNotifications();
    poser({ essai });
    await rafraichirRappel();
    a(26, 12);
    await rafraichirRappel();
    poser({ essai: { ...essai, arrete: true } });
    await rafraichirRappel();
    expect(jours()).not.toContain('2026-12-26');
    expect(jours()[0]).toBe('2026-12-27');
    expect(heures()).toEqual(new Set(['19:00']));
  });

  it('nor on the next day, when the warning came again', async () => {
    await activerNotifications();
    poser({ essai });
    a(26, 12);
    await rafraichirRappel();
    expect(telephone.prevus.find((r) => r.title === FIN)!.at).toBe('2026-12-27T10:00');
    a(27, 12);
    await rafraichirRappel();
    expect(jours()).not.toContain('2026-12-27');
    a(29, 8);
    await rafraichirRappel();
    expect(telephone.prevus[0]!.at).toBe('2026-12-29T19:00');
  });

  it('stopped before that warning, its day has the challenge’s again', async () => {
    await activerNotifications();
    poser({ essai });
    a(26, 9);
    await rafraichirRappel();
    poser({ essai: { ...essai, arrete: true } });
    await rafraichirRappel();
    expect(telephone.prevus[0]!.at).toBe('2026-12-26T19:00');
  });

  it('a later hour, chosen in the month, rings the same day all the same', async () => {
    poser({ heure: '09:00' });
    await activerRappel();
    a(23, 10);
    poser({ heure: '21:00' });
    await rafraichirRappel();
    expect(telephone.prevus[0]!.at).toBe('2026-12-23T21:00');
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

  it('after a trial, the switch for the daily reminder does not say « on » for nothing', async () => {
    poser({ faits: {}, essai });
    await activerRappel();
    vi.setSystemTime(new Date('2026-12-29T08:00:00'));
    await rafraichirRappel();
    expect(telephone.prevus).toEqual([]);
    expect(await etatNotifications()).toBe('a_proposer');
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

// Taken in the Plus window, or on the account page, by a reader without a month nor any
// reminder.
describe('a free trial begun elsewhere than in the month', () => {
  const titres = () => telephone.prevus.map((r) => r.title);

  it('notifications allowed: its end is planned at once, and nothing else', async () => {
    expect(await noterEssai(essai)).toEqual({ le: '26 décembre', etat: 'actives' });
    expect(telephone.enabled).toBe(true);
    expect(titres()).toEqual([FIN]);
    // The switch for the daily reminder stays off, at each opening too.
    expect(await etatNotifications()).toBe('a_proposer');
    await rafraichirRappel();
    expect(titres()).toEqual([FIN]);
  });

  it('planned before the store has answered: the app may be closed by then', async () => {
    seraRenouvele = () => new Promise(() => {});
    const attente = noterEssai(essai);
    await vi.advanceTimersByTimeAsync(50);
    expect(telephone.prevus.map((r) => r.title)).toEqual([FIN]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(await attente).toMatchObject({ etat: 'actives' });
  });

  it('stopped already, says the store: nothing of it is left on the phone', async () => {
    seraRenouvele = async () => false;
    expect(await noterEssai(essai)).toMatchObject({ le: '', arrete: true });
    expect(telephone.prevus).toEqual([]);
  });

  it('the phone was never asked: the reader is, and it is planned with a yes', async () => {
    telephone.permission = 'prompt';
    expect(await noterEssai(essai)).toEqual({ le: '26 décembre', etat: 'a_proposer' });
    expect(titres()).toEqual([]);
    expect(await activerRappel()).toBe('actives');
    expect(titres()).toEqual([FIN]);
  });

  it('blocked, then allowed in the phone’s settings: planned at the next opening', async () => {
    telephone.permission = 'denied';
    expect((await noterEssai(essai)).etat).toBe('bloquees');
    await rafraichirRappel();
    expect(titres()).toEqual([]);
    telephone.permission = 'granted';
    await rafraichirRappel();
    expect(titres()).toEqual([FIN]);
  });

  it('noted too late for the phone: no day is promised', async () => {
    vi.setSystemTime(new Date('2026-12-28T11:00:00'));
    expect((await noterEssai(essai)).le).toBe('');
  });

  it('no trial: allowed notifications are not turned on by an opening', async () => {
    await rafraichirRappel();
    expect(telephone.enabled).toBe(false);
  });
});
