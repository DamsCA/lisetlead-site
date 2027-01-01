import { beforeEach, describe, expect, it, vi } from 'vitest';

// The welcome books of an account that never opened the library (1 Jan 2027).

let qui: string | null = 'u1';
let cadeauLe: string | null = null;
let livres: Set<string>;
let panne: 'lecture' | 'copie' | null = null;
let copies = 0;

vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: qui ? { id: qui } : null }),
}));
vi.mock('@/utils/r2', () => ({
  r2Storage: {
    getR2Url: () => 'https://r2',
    getR2Client: () => ({
      fetch: async (u: string) =>
        Response.json({ hash: u.split('/').pop()!.replace('.json', ''), fileName: 'x.epub' }),
    }),
    copyObject: async () => {
      copies++;
      return new Response(null, { status: panne === 'copie' ? 500 : 200 });
    },
  },
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      if (table === 'files') return { insert: async () => ({ error: null }) };
      if (table === 'books')
        return {
          select: () => ({
            eq: async () =>
              panne === 'lecture'
                ? { count: null, error: { message: 'down' } }
                : { count: livres.size, error: null },
          }),
          upsert: async (l: { book_hash: string }) => {
            livres.add(l.book_hash);
            return { error: null };
          },
        };
      return {
        update: (v: { welcome_gift_at: string | null }) => ({
          eq: () => {
            if (v.welcome_gift_at === null) {
              cadeauLe = null;
              return Promise.resolve({ error: null });
            }
            return {
              is: () => ({
                select: async () => {
                  if (cadeauLe) return { data: [], error: null };
                  cadeauLe = v.welcome_gift_at;
                  return { data: [{ id: 'u1' }], error: null };
                },
              }),
            };
          },
        }),
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: { id: 'u1', welcome_gift_at: cadeauLe } }),
          }),
        }),
      };
    },
  }),
}));

import { POST } from '@/app/api/livres-offerts/route';
import { giveWelcomeGift, waitForGiftOnItsWay } from '@/libs/ouiread/welcomeGift';

const demande = () =>
  POST(new Request('https://x/api/livres-offerts', { method: 'POST', headers: {} }));

beforeEach(() => {
  process.env['R2_BUCKET_NAME'] = 'b';
  qui = 'u1';
  cadeauLe = null;
  livres = new Set();
  panne = null;
  copies = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('api/livres-offerts', () => {
  it('puts the three books on the shelf of a new account', async () => {
    const r = await demande();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ hash: 'it-works' });
    expect([...livres]).toEqual(['it-works', 'ca-marche', 'guide-formule']);
  });

  it('gives them once, even when asked twice at the same time', async () => {
    const rs = await Promise.all([demande(), demande()]);
    const hashes = await Promise.all(rs.map(async (r) => (await r.json()).hash));
    expect(hashes.filter(Boolean)).toEqual(['it-works']);
    expect(copies).toBe(6);
  });

  it('leaves a shelf that has books as it is', async () => {
    livres.add('le-sien');
    expect(await (await demande()).json()).toEqual({ hash: null });
    expect(copies).toBe(0);
    expect(cadeauLe).toBeNull();
  });

  it('does not give them again to somebody who removed them', async () => {
    cadeauLe = '2026-12-01T00:00:00Z';
    expect(await (await demande()).json()).toEqual({ hash: null });
    expect(copies).toBe(0);
  });

  it.each(['lecture', 'copie'] as const)('asks to come back after a failure (%s)', async (p) => {
    panne = p;
    expect((await demande()).status).toBe(503);
    expect(cadeauLe).toBeNull();
    panne = null;
    expect((await demande()).status).toBe(200);
    expect(livres.size).toBe(3);
  });

  it('wants an account', async () => {
    qui = null;
    expect((await demande()).status).toBe(401);
  });
});

describe('the library, opened while the books are on their way', () => {
  it('waits for them and names the one to unwrap', async () => {
    const don = giveWelcomeGift('u1');
    expect(await waitForGiftOnItsWay('u1')).toBe('it-works');
    expect(livres.size).toBe(3);
    await don;
  });

  it('waits for nothing when the gift is old, or was never given', async () => {
    expect(await waitForGiftOnItsWay('u1')).toBeNull();
    cadeauLe = '2026-12-01T00:00:00Z';
    expect(await waitForGiftOnItsWay('u1')).toBeNull();
  });
});
