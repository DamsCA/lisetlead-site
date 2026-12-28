import { beforeEach, describe, expect, it, vi } from 'vitest';

// The public leaderboard (audit of 30 Nov 2026): computed at most every 45
// seconds instead of reading the whole round on every visit; the reader's own
// figures are still read fresh.

const validateUserAndTokenMock = vi.fn();
let lignes: Array<Record<string, unknown>> = [];
let lignesAvant: Array<Record<string, unknown>> = [];
let avant = false;
const lectures: Array<{ lecteur: unknown }> = [];

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const q: Record<string, unknown> = {
        select: () => q,
        in: (_c: string, ids: string[]) =>
          table === 'profiles'
            ? Promise.resolve({
                data: ids.map((id) => ({ user_id: id, pseudo: `P-${id}`, avatar_version: null })),
              })
            : q,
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
          const toutes = { data: lignes, error: null };
          lectures.push({ lecteur: null });
          return Object.assign(Promise.resolve(toutes), {
            eq: (_c: string, id: string) => {
              lectures[lectures.length - 1] = { lecteur: id };
              return Promise.resolve({
                data: lignes.filter((l) => l['user_id'] === id),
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
import { aujourdhui, TYPE_MINUTES } from '@/libs/ouiread/defi';

const minutes = (id: string, n: number, jour = aujourdhui()) => ({
  user_id: id,
  usage_type: TYPE_MINUTES,
  usage_date: jour,
  count: n,
  metadata: null,
});

const demande = (jeton?: string) =>
  GET(
    new Request('https://lisetlead.com/api/defi/classement', {
      headers: jeton ? { authorization: `Bearer ${jeton}` } : {},
    }),
  );

beforeEach(() => {
  viderCacheClassement();
  lectures.length = 0;
  lignesAvant = [];
  avant = false;
  lignes = [minutes('a', 30), minutes('b', 10)];
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: null });
});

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
    vi.useFakeTimers({ now: new Date('2026-12-28T10:00:00Z'), toFake: ['Date'] });
    try {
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
      expect(d.moi.semaine.map((j: { lu: boolean }) => j.lu)).toEqual([
        false,
        false,
        false,
        true,
        false,
        false,
        false,
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the streaks when a new round begins', async () => {
    vi.useFakeTimers({ now: new Date('2027-01-02T10:00:00Z'), toFake: ['Date'] });
    try {
      lignes = [
        minutes('a', 30, '2027-01-01'),
        minutes('a', 30, '2027-01-02'),
        minutes('b', 30, '2027-01-02'),
      ];
      lignesAvant = [
        minutes('a', 30, '2026-12-30'),
        minutes('a', 30, '2026-12-31'),
        minutes('b', 30, '2026-12-31'),
      ];
      validateUserAndTokenMock.mockResolvedValue({ user: { id: 'a' } });
      const d = await (await demande('jeton')).json();
      expect(d.classement.map((l: { serie: number }) => l.serie)).toEqual([4, 1]);
      expect(d.moi).toMatchObject({ serie: 4, avance: 50, pourPasser: null });
      expect(d.moi.semaine.map((j: { lu: boolean }) => j.lu)).toEqual([
        false,
        false,
        false,
        true,
        true,
        true,
        true,
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});
