import { beforeEach, describe, expect, it, vi } from 'vitest';

// The reminder of the phone apps (utils/rappelAppli.ts), with a pretend phone.

type Rappels = { enabled: boolean; reminders: Array<{ at: string; title: string }> };
const telephone = {
  enabled: false,
  permission: 'prompt' as 'granted' | 'denied' | 'prompt',
  opened: false,
  reponse: 'granted' as 'granted' | 'denied',
  prevus: [] as Rappels['reminders'],
  ancien: false,
};
let appli = true;

vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: () => appli,
  isWebAppPlatform: () => !appli,
  ourApiUrl: (c: string) => c,
}));
vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));
vi.mock('@/utils/rappelNatif', () => ({
  readingReminderState: vi.fn(async () => {
    if (telephone.ancien) throw new Error('No command readingReminderState');
    const { enabled, permission, opened } = telephone;
    telephone.opened = false;
    return { enabled, permission, opened };
  }),
  requestReadingReminderPermission: vi.fn(async () => {
    telephone.permission = telephone.reponse;
    return { permission: telephone.permission };
  }),
  setReadingReminders: vi.fn(async (r: Rappels) => {
    telephone.enabled = r.enabled;
    telephone.prevus = r.reminders;
  }),
}));

const { activerNotifications, couperNotifications, etatNotifications } = await import(
  '@/utils/notifications'
);
const { noterInscription, noterLecture, rafraichirRappel, reprendreRappel, suspendreRappel } =
  await import('@/utils/rappelAppli');
const { setReadingReminders } = await import('@/utils/rappelNatif');

describe('the reading reminder in the phone apps', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-23T08:00:00Z') });
    vi.clearAllMocks();
    const memoire = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (c: string) => memoire.get(c) ?? null,
      setItem: (c: string, v: string) => void memoire.set(c, v),
      removeItem: (c: string) => void memoire.delete(c),
    });
    appli = true;
    Object.assign(telephone, {
      enabled: false,
      permission: 'prompt',
      opened: false,
      reponse: 'granted',
      prevus: [],
      ancien: false,
    });
  });

  it('is offered, turned on after the phone’s own window, and turned off', async () => {
    expect(await etatNotifications()).toBe('a_proposer');
    expect(await activerNotifications()).toBe('actives');
    expect(await etatNotifications()).toBe('actives');
    expect(telephone.prevus.length).toBeGreaterThanOrEqual(6);
    expect(await couperNotifications()).toBe(true);
    expect(telephone.prevus).toEqual([]);
    expect(await etatNotifications()).toBe('a_proposer');
  });

  const invitations = () =>
    telephone.prevus.filter((r) => r.title.startsWith('Gagnez 1 mois')).map((r) => r.at);

  it('invites a reader who has not signed up, one evening, and never again', async () => {
    vi.setSystemTime(new Date('2027-01-02T08:00:00Z'));
    await activerNotifications();
    // Nobody has said yet whether they signed up.
    expect(invitations()).toEqual([]);
    await noterInscription(false);
    const [soir, ...autres] = invitations();
    expect(soir).toMatch(/^2027-01-0[23]T19:00$/);
    expect(autres).toEqual([]);
    vi.setSystemTime(new Date('2027-01-02T09:00:00Z'));
    await rafraichirRappel();
    expect(invitations()).toEqual([soir]);
    // Shown: the days after have their usual reminder.
    vi.setSystemTime(new Date('2027-01-04T08:00:00Z'));
    await rafraichirRappel();
    expect(invitations()).toEqual([]);
    expect(telephone.prevus.length).toBeGreaterThanOrEqual(6);
  });

  it('no longer invites a reader who has just signed up', async () => {
    vi.setSystemTime(new Date('2027-01-02T08:00:00Z'));
    await activerNotifications();
    await noterInscription(false);
    expect(invitations()).toHaveLength(1);
    await noterInscription(true);
    expect(invitations()).toEqual([]);
  });

  it('plans nothing for the challenge when reminders were never turned on', async () => {
    vi.setSystemTime(new Date('2027-01-02T08:00:00Z'));
    await noterInscription(false);
    expect(setReadingReminders).not.toHaveBeenCalled();
  });

  it('plans nothing when the reader says no to the phone', async () => {
    telephone.reponse = 'denied';
    expect(await activerNotifications()).toBe('refusees');
    expect(setReadingReminders).not.toHaveBeenCalled();
    expect(await etatNotifications()).toBe('bloquees');
  });

  it('offers nothing in an app from before the reminder', async () => {
    telephone.ancien = true;
    expect(await etatNotifications()).toBe('indisponible');
    expect(await rafraichirRappel()).toBe(false);
    await noterLecture(20);
  });

  it('drops the day’s reminder at the 15th minute, once', async () => {
    await activerNotifications();
    const avant = telephone.prevus.length;
    await noterLecture(14);
    expect(telephone.prevus).toHaveLength(avant);
    await noterLecture(15);
    expect(telephone.prevus.map((r) => r.at.slice(0, 10))).not.toContain('2026-12-23');
    expect(telephone.prevus[0]!.title).toContain('l’heure de lire');
    vi.mocked(setReadingReminders).mockClear();
    await noterLecture(16);
    expect(setReadingReminders).not.toHaveBeenCalled();
  });

  it('knows a series kept on the site', async () => {
    await noterLecture(3, 4);
    await activerNotifications();
    expect(telephone.prevus[0]!.title).toContain('l’heure de lire');
  });

  it('says once that a reminder opened the app, whoever asked the phone first', async () => {
    await activerNotifications();
    telephone.opened = true;
    await etatNotifications(); // The library's card asks before the opening does.
    expect(await rafraichirRappel()).toBe(true);
    expect(await rafraichirRappel()).toBe(false);
  });

  it('waits while the reader is signed out, and comes back with the next sign-in', async () => {
    await activerNotifications();
    await suspendreRappel();
    await suspendreRappel();
    expect(telephone.enabled).toBe(false);
    expect(telephone.prevus).toEqual([]);
    await reprendreRappel();
    expect(telephone.enabled).toBe(true);
    expect(telephone.prevus.length).toBeGreaterThanOrEqual(6);
  });

  it('does not come back for a reader who had turned it off', async () => {
    await activerNotifications();
    await couperNotifications();
    await suspendreRappel();
    await reprendreRappel();
    expect(telephone.enabled).toBe(false);
  });

  it('does nothing on the site', async () => {
    appli = false;
    await noterLecture(20, 3);
    await suspendreRappel();
    await reprendreRappel();
    expect(await rafraichirRappel()).toBe(false);
    expect(setReadingReminders).not.toHaveBeenCalled();
  });
});
