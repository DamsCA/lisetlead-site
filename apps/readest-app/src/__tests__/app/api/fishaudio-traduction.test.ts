import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

// « It Works » is read by every reader in « Ça marche »'s French (owner's
// decision, 2 Dec 2026: « fais celui qui me coûte le moins cher »). The table
// sits in the private bucket under traductions/<fingerprint>.json; signed-in
// readers fetch it, and the list of our books says which books have one.

const IT_WORKS = '53bac1925a8cbe10a7e06a83dc6be0d3';
const TABLE = {
  lang: 'fr',
  pairs: [
    ['Publisher’s Note', 'Note de l’éditeur'],
    [
      'If you know what you want, you can have it.',
      'Si vous savez ce que vous voulez, vous pouvez l’avoir.',
    ],
    ['broken', 42],
  ],
};
const R2: Record<string, string> = {
  'cadeaux/ca-marche.json': JSON.stringify({ hash: 'a'.repeat(32) }),
  'cadeaux/ca-marche.txt':
    'Note de l’éditeur. Si vous savez ce que vous voulez, vous pouvez l’avoir.',
  [`traductions/${IT_WORKS}.json`]: JSON.stringify(TABLE),
  'traductions/pas-une-empreinte.json': '{}',
};

const hooks = vi.hoisted(() => ({ user: null as null | { id: string } }));

vi.mock('@/utils/access', () => ({
  validateUserAndToken: async (auth: string | null) =>
    auth && hooks.user ? { user: hooks.user, token: 't' } : {},
}));

vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => ({
    env: {
      VOICE_CACHE: {
        get: async (key: string) =>
          key in R2 ? { arrayBuffer: async () => new TextEncoder().encode(R2[key]).buffer } : null,
        put: async () => undefined,
        list: async ({ prefix }: { prefix: string }) => ({
          objects: Object.keys(R2)
            .filter((k) => k.startsWith(prefix))
            .map((key) => ({ key })),
          truncated: false,
        }),
      },
    },
  }),
}));

const ask = async (livre: string, auth = 'Bearer t') => {
  const { GET } = await import('@/app/api/fishaudio/traduction/route');
  return GET(
    new NextRequest(`https://lisetlead.com/api/fishaudio/traduction?livre=${livre}`, {
      headers: auth ? { authorization: auth } : {},
    }),
  );
};

describe('api/fishaudio/traduction', () => {
  beforeEach(() => {
    hooks.user = { id: 'reader' };
  });

  it('refuses a visitor who is not signed in', async () => {
    hooks.user = null;
    const res = await ask(IT_WORKS);
    expect(res.status).toBe(401);
  });

  it('hands our French to a signed-in reader, well-formed pairs only', async () => {
    const res = await ask(IT_WORKS);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { lang: string; pairs: string[][] };
    expect(body.lang).toBe('fr');
    expect(body.pairs).toEqual(TABLE.pairs.slice(0, 2));
  });

  it('answers 404 for a book without one, and for anything that is not a fingerprint', async () => {
    expect((await ask('b'.repeat(32))).status).toBe(404);
    expect((await ask('../cadeaux/ca-marche')).status).toBe(404);
    expect((await ask('pas-une-empreinte')).status).toBe(404);
  });

  it('lists the books whose French is ours with our books', async () => {
    const { GET } = await import('@/app/api/fishaudio/livres/route');
    const body = (await (await GET()).json()) as { hashes: string[]; traduits: string[] };
    expect(body.traduits).toEqual([IT_WORKS]);
    expect(body.hashes).toEqual(['a'.repeat(32)]);
  });
});
