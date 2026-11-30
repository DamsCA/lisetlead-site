import { beforeEach, describe, expect, it, vi } from 'vitest';

// Errors the reader sees on the profile and news routes (audit of 30 Nov 2026):
// French, never the database's own words. A refusal the reader can fix keeps
// its code (the site and the app turn it into their sentence) with the French
// sentence beside it.

const validateUserAndTokenMock = vi.fn();
let erreurBase: { code?: string; message: string } | null = null;
let pris = false;

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: { id: 'u1', app_metadata: {} } }, error: null }),
        updateUserById: async () => ({ error: erreurBase }),
      },
    },
    from: () => {
      const q: Record<string, unknown> = {
        select: () => q,
        eq: () => q,
        neq: () => q,
        ilike: () => q,
        limit: async () => ({ data: pris ? [{ user_id: 'autre' }] : [] }),
        maybeSingle: async () => ({ data: null, error: erreurBase }),
        upsert: async () => ({ error: erreurBase }),
      };
      return q;
    },
  }),
}));

import { GET, POST } from '@/app/api/profile/route';
import { POST as nouvelles } from '@/app/api/nouvelles/route';

const requete = (url: string, corps?: unknown) =>
  new Request(url, {
    method: corps === undefined ? 'GET' : 'POST',
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: corps === undefined ? undefined : JSON.stringify(corps),
  });

beforeEach(() => {
  erreurBase = null;
  pris = false;
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: { id: 'u1' }, token: 't' });
});

describe('profile errors', () => {
  it('a database failure says so in French, without its own words', async () => {
    erreurBase = { message: 'relation "profiles" does not exist' };
    const lu = await GET(requete('https://x/api/profile') as never);
    expect(lu.status).toBe(500);
    expect((await lu.json()).error).toMatch(/^Votre profil n’a pas pu être lu/);
    const ecrit = await POST(requete('https://x/api/profile', { pseudo: 'Didine' }) as never);
    const { error } = await ecrit.json();
    expect(error).toMatch(/Réessayez/);
    expect(error).not.toMatch(/relation|exist/);
  });

  it('a taken pseudo keeps its code, with the French sentence', async () => {
    pris = true;
    const r = await POST(requete('https://x/api/profile', { pseudo: 'Didine' }) as never);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({
      error: 'PSEUDO_TAKEN',
      message: 'Ce pseudo est déjà pris. Choisissez-en un autre.',
    });
    // The unique index's answer is the same refusal.
    pris = false;
    erreurBase = { code: '23505', message: 'duplicate key value violates unique constraint' };
    expect(
      (await (await POST(requete('https://x/api/profile', { pseudo: 'Didine' }) as never)).json())
        .error,
    ).toBe('PSEUDO_TAKEN');
  });

  it('asks to sign in, in French', async () => {
    validateUserAndTokenMock.mockResolvedValueOnce({ user: null, token: null });
    const r = await GET(requete('https://x/api/profile') as never);
    expect(r.status).toBe(401);
    expect((await r.json()).error).toBe('Connectez-vous pour modifier votre profil.');
  });
});

describe('news consent errors', () => {
  it('answers in French when the choice cannot be saved', async () => {
    erreurBase = { message: 'Database error updating user' };
    const r = await nouvelles(requete('https://x/api/nouvelles', { oui: true }) as never);
    expect(r.status).toBe(500);
    const { error } = await r.json();
    expect(error).toMatch(/Votre choix n’a pas pu être enregistré/);
    const mauvais = await nouvelles(
      requete('https://x/api/nouvelles', { oui: 'peut-être' }) as never,
    );
    expect((await mauvais.json()).error).toBe('Choisissez oui ou non.');
  });
});
