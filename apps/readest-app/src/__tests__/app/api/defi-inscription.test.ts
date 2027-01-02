import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// « Je m’inscris » (1 Jan 2027): one row per reader for the round, whatever the number of
// taps, and the next answer of the leaderboard counts them.

const validateUserAndTokenMock = vi.fn();
const upsert = vi.fn();
let erreur: { message: string } | null = null;

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => ({
      upsert: async (ligne: unknown, options: unknown) => {
        upsert(table, ligne, options);
        return { error: erreur };
      },
    }),
  }),
}));

import { POST } from '@/app/api/defi/inscription/route';

const demande = async () => {
  const r = await POST(
    new Request('https://lisetlead.com/api/defi/inscription', {
      method: 'POST',
      headers: { authorization: 'Bearer jeton' },
    }),
  );
  return { status: r.status, corps: (await r.json()) as Record<string, unknown> };
};
const le = (date: string) => vi.useFakeTimers({ now: new Date(date), toFake: ['Date'] });

beforeEach(() => {
  le('2027-01-01T18:00:00Z');
  erreur = null;
  upsert.mockReset();
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: { id: 'u1' } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('POST /api/defi/inscription', () => {
  it('signs the reader up, dated from the round’s first day, once', async () => {
    expect(await demande()).toEqual({ status: 200, corps: { inscrit: true } });
    expect(upsert).toHaveBeenCalledWith(
      'usage_stats',
      {
        user_id: 'u1',
        usage_type: 'defi_inscription',
        usage_date: '2027-01-08',
        count: 1,
        metadata: { le: '2027-01-01T18:00:00.000Z' },
      },
      { onConflict: 'user_id,usage_type,usage_date', ignoreDuplicates: true },
    );
  });

  it('asks for an account', async () => {
    validateUserAndTokenMock.mockResolvedValue({ user: null });
    expect((await demande()).status).toBe(401);
    expect(upsert).not.toHaveBeenCalled();
  });

  it('signs nobody up once ten days are no longer possible', async () => {
    le('2027-01-22T12:00:00Z');
    expect((await demande()).status).toBe(200);
    le('2027-01-23T00:00:00Z');
    expect(await demande()).toEqual({
      status: 409,
      corps: { inscrit: false, raison: 'trop_tard' },
    });
  });

  it('says so when it could not be saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    erreur = { message: 'panne' };
    expect((await demande()).status).toBe(503);
  });
});
