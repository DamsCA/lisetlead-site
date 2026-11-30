import { beforeEach, describe, expect, it, vi } from 'vitest';

// The public leaderboard (audit of 30 Nov 2026): computed at most every 45
// seconds instead of reading the whole round on every visit; the reader's own
// figures are still read fresh.

const validateUserAndTokenMock = vi.fn();
let lignes: Array<Record<string, unknown>> = [];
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
        order: () => q,
        eq: () => q,
        maybeSingle: async () => ({ data: { pseudo: 'Moi', avatar_version: null } }),
        range: () => {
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

const minutes = (id: string, n: number) => ({
  user_id: id,
  usage_type: TYPE_MINUTES,
  usage_date: aujourdhui(),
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
});
