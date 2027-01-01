import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The public leaderboard (audit of 30 Nov 2026): computed at most every 45
// seconds instead of reading the whole round on every visit; the reader's own
// figures are still read fresh.

const validateUserAndTokenMock = vi.fn();
let lignes: Array<Record<string, unknown>> = [];
let lignesAvant: Array<Record<string, unknown>> = [];
let avant = false;
let types: string[] = [];
const lectures: Array<{ lecteur: unknown }> = [];
/** The rows of the kind asked for: minutes and books, or those who signed up. */
const duType = () => lignes.filter((l) => types.includes(String(l['usage_type'])));

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const q: Record<string, unknown> = {
        select: () => q,
        in: (_c: string, ids: string[]) => {
          if (table === 'profiles')
            return Promise.resolve({
              data: ids.map((id) => ({ user_id: id, pseudo: `P-${id}`, avatar_version: null })),
            });
          types = ids;
          return q;
        },
        gte: () => q,
        lte: () => q,
        lt: () => {
          avant = true;
          return q;
        },
        order: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { pseudo: 'Moi', avatar_version: null } }),
        range: () => {
          if (avant) {
            avant = false;
            return Promise.resolve({ data: lignesAvant, error: null });
          }
          const voulues = duType();
          if (types.includes(TYPE_MINUTES)) lectures.push({ lecteur: null });
          return Object.assign(Promise.resolve({ data: voulues, error: null }), {
            eq: (_c: string, id: string) => {
              if (types.includes(TYPE_MINUTES)) lectures[lectures.length - 1] = { lecteur: id };
              return Promise.resolve({
                data: voulues.filter((l) => l['user_id'] === id),
                error: null,
              });
            },
          });
        },
      };
      return q;
    },
  }),
}));

import { GET } from '@/app/api/defi/classement/route';
import { viderCacheClassement } from '@/app/api/defi/cache';
import { aujourdhui, TYPE_INSCRIPTION, TYPE_MINUTES } from '@/libs/ouiread/defi';

const minutes = (id: string, n: number, jour = aujourdhui()) => ({
  user_id: id,
  usage_type: TYPE_MINUTES,
  usage_date: jour,
  count: n,
  metadata: null,
});

const inscription = (id: string, le: string) => ({
  user_id: id,
  usage_type: TYPE_INSCRIPTION,
  usage_date: '2027-01-08',
  count: 1,
  metadata: { le },
});

const demande = (jeton?: string) =>
  GET(
    new Request('https://lisetlead.com/api/defi/classement', {
      headers: jeton ? { authorization: `Bearer ${jeton}` } : {},
    }),
  );

const le = (date: string) => vi.useFakeTimers({ now: new Date(date), toFake: ['Date'] });
afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  le('2026-12-20T10:00:00Z');
  viderCacheClassement();
  lectures.length = 0;
  lignesAvant = [];
  avant = false;
  lignes = [minutes('a', 30), minutes('b', 10)];
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: null });
});

const semaineLue = (d: { moi: { semaine: Array<{ lu: boolean }> } }) =>
  d.moi.semaine.map((j) => j.lu);

describe('GET /api/defi/classement', () => {
  it('reads the whole round once, then serves it from the cache', async () => {
    const premier = await (await demande()).json();
    const second = await (await demande()).json();
    expect(premier.classement.map((l: { pseudo: string }) => l.pseudo)).toEqual(['P-a', 'P-b']);
    expect(second).toEqual(premier);
    expect(lectures.filter((l) => l.lecteur === null)).toHaveLength(1);
  });

  it('gives the reader fresh figures, ranked against the cached leaderboard', async () => {
    await demande();
    // The reader « b » reads more after the leaderboard was computed.
    lignes = [minutes('a', 30), minutes('b', 40)];
    validateUserAndTokenMock.mockResolvedValue({ user: { id: 'b' } });
    const d = await (await demande('jeton')).json();
    expect(d.moi).toMatchObject({ points: 60, minutesAujourdhui: 40, rang: 1 });
    // Only the reader's own rows were read again.
    expect(lectures.filter((l) => l.lecteur === null)).toHaveLength(1);
    expect(lectures.at(-1)).toEqual({ lecteur: 'b' });
  });

  // « Pour les 3 premiers, on doit avoir leur streak et tout » (28 Dec 2026).
  it('gives each reader’s streak, minutes, days and books', async () => {
    le('2026-12-28T10:00:00Z');
    lignes = [
      minutes('a', 30, '2026-12-26'),
      minutes('a', 30, '2026-12-27'),
      minutes('a', 30, '2026-12-28'),
      minutes('b', 60, '2026-12-25'),
    ];
    validateUserAndTokenMock.mockResolvedValue({ user: { id: 'b' } });
    const d = await (await demande('jeton')).json();
    expect(d.classement[0]).toMatchObject({ rang: 1, serie: 3, minutes: 90, joursLus: 3 });
    expect(d.classement[1]).toMatchObject({ rang: 2, serie: 0, minutes: 60, joursLus: 1 });
    // The reader's own week, and what is missing to pass the one above.
    expect(d.moi.pourPasser).toBe(150 - 80 + 1);
    expect(semaineLue(d)).toEqual([false, false, false, true, false, false, false]);
    // Nobody signs up for a round that begins at once.
    expect(d).toMatchObject({ inscrits: null, depart: [] });
  });

  it('keeps the streaks when a new round begins', async () => {
    le('2027-02-02T10:00:00Z');
    lignes = [
      minutes('a', 30, '2027-02-01'),
      minutes('a', 30, '2027-02-02'),
      minutes('b', 30, '2027-02-02'),
    ];
    lignesAvant = [
      minutes('a', 30, '2027-01-30'),
      minutes('a', 30, '2027-01-31'),
      minutes('b', 30, '2027-01-31'),
    ];
    validateUserAndTokenMock.mockResolvedValue({ user: { id: 'a' } });
    const d = await (await demande('jeton')).json();
    expect(d.classement.map((l: { serie: number }) => l.serie)).toEqual([4, 1]);
    expect(d.moi).toMatchObject({ serie: 4, avance: 50, pourPasser: null });
    expect(semaineLue(d)).toEqual([false, false, false, true, true, true, true]);
  });
});

// January 2027: signed up from the 1st, everyone at zero on the 8th.
describe('GET /api/defi/classement, before the first day that counts', () => {
  beforeEach(() => {
    lignes = [
      inscription('b', '2027-01-01T18:00:00Z'),
      inscription('a', '2027-01-02T07:00:00Z'),
      inscription('c', '2027-01-01T20:00:00Z'),
    ];
    // The days read until now: before the round, all of them.
    lignesAvant = [
      minutes('a', 30, '2026-12-31'),
      minutes('a', 40, '2027-01-01'),
      minutes('a', 20, '2027-01-02'),
    ];
    le('2027-01-02T10:00:00Z');
  });

  it('shows who signed up, the latest first, and nobody’s points', async () => {
    const d = await (await demande()).json();
    expect(d.manche).toMatchObject({ avant: true, enCours: false, termine: false });
    expect(d).toMatchObject({ inscrits: 3, participants: 0, classement: [] });
    expect(d.depart).toEqual([
      { pseudo: 'P-a', avatar: null },
      { pseudo: 'P-c', avatar: null },
      { pseudo: 'P-b', avatar: null },
    ]);
  });

  it('keeps the reader’s streak, week and minutes of the day, with no point yet', async () => {
    validateUserAndTokenMock.mockResolvedValue({ user: { id: 'a' } });
    const d = await (await demande('jeton')).json();
    expect(d.moi).toMatchObject({
      inscrit: true,
      points: 0,
      joursLus: 0,
      rang: null,
      serie: 3,
      minutesAujourdhui: 20,
    });
    expect(semaineLue(d)).toEqual([false, false, false, false, true, true, true]);
    expect(d.depart[0]).toEqual({ pseudo: 'P-a', avatar: null, moi: true });
    validateUserAndTokenMock.mockResolvedValue({ user: { id: 'z' } });
    expect((await (await demande('jeton')).json()).moi.inscrit).toBe(false);
  });

  it('once it has begun, gives the leaderboard and no starting line', async () => {
    le('2027-01-08T10:00:00Z');
    lignes.push(minutes('b', 20, '2027-01-08'));
    const d = await (await demande()).json();
    expect(d.manche).toMatchObject({ avant: false, enCours: true });
    expect(d).toMatchObject({ inscrits: 3, participants: 1, depart: [] });
    expect(d.classement).toHaveLength(1);
    expect(d.classement[0]).toMatchObject({ pseudo: 'P-b', points: 40, joursLus: 1 });
  });

  // « Que tout le monde voit le nombre de participants qui augmente » (1 Jan 2027).
  it('counts once those who signed up and those who read', async () => {
    le('2027-01-10T10:00:00Z');
    lignes = [
      minutes('a', 30, '2027-01-09'),
      minutes('c', 20, '2027-01-09'),
      inscription('a', '2027-01-02T10:00:00Z'),
      inscription('b', '2027-01-03T10:00:00Z'),
    ];
    const d = await (await demande()).json();
    expect(d).toMatchObject({ participants: 2, inscrits: 2, joueurs: 3 });
  });
});
