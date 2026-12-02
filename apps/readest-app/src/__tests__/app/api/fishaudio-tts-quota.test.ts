import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

// Premium voices run on Fish Audio's free model. Plus readers are capped at
// about 2 hours a month (1 hour at the Africa price); a few accounts (public.plans.voice_unlimited, the
// owner's own) listen without the cap. Free readers get a short monthly taste
// that counts every sentence, even one already in the shared memory, except
// for our own books read by Claire or Mathieu (owner's decision, 1 Dec 2026):
// every reader hears those from the shared memory without counting, a new
// sentence being bounded per reader. Every allowance is reserved before Fish
// is called, and only our voices and format are ever forwarded.

const CA_MARCHE = 'Note de l’éditeur. L’ami le lui a rendu avec ces seuls mots : « Ça marche. »';
const GUIDE = 'Ce guide t’en donne six, en français. Un par jour : lis-le, fais l’exercice.';
const LIBRARY = 'Le fonceur ne recule jamais. Il avance, encore et encore.';
const CLAIRE = 'da05ae30d8c0428eb47498df524e448c';
const MATHIEU = 'b6efa2e7896645c28589046c576ddb2e';
const CLEMENCE = 'a288bdc744da4ad194921adad6863175';

// The private bucket: the shared audio, and our books' texts next to the books.
const R2: Record<string, string> = {
  'cadeaux/ca-marche.epub': 'epub',
  'cadeaux/ca-marche.json': JSON.stringify({ hash: 'hash-ca-marche' }),
  'cadeaux/ca-marche.txt': CA_MARCHE,
  'cadeaux/guide-formule.json': JSON.stringify({ hash: 'hash-guide' }),
  'cadeaux/guide-formule.txt': GUIDE,
  'cadeaux/sans-texte.json': JSON.stringify({ hash: 'hash-sans-texte' }),
  'catalogue/le-fonceur.epub': 'epub',
  'catalogue/le-fonceur.txt': LIBRARY,
};

const hooks = vi.hoisted(() => ({
  plan: 'plus' as string,
  used: {} as Record<string, number>,
  reserved: [] as Array<{ type: string; amount: number }>,
  released: [] as Array<{ type: string; amount: number }>,
  tracked: [] as Array<{ type: string; chars: number }>,
  usageDown: false,
  flag: { data: null as unknown, error: null as unknown },
  fishCalls: [] as Array<{ model: string; body: Record<string, unknown> }>,
  fishStatus: 200,
  cached: false,
  withBucket: true,
  zone: 'monde' as 'monde' | 'afrique',
}));

vi.mock('@/libs/ouiread/zoneAbonne', () => ({
  zoneAbonne: async () => hooks.zone,
}));

vi.mock('@opennextjs/cloudflare', () => ({
  getCloudflareContext: () => {
    if (!hooks.withBucket) throw new Error('no cloudflare context in tests');
    return {
      env: {
        VOICE_CACHE: {
          get: async (key: string) => {
            if (key in R2) {
              return { arrayBuffer: async () => new TextEncoder().encode(R2[key]).buffer };
            }
            return hooks.cached ? { arrayBuffer: async () => new Uint8Array([9]).buffer } : null;
          },
          put: async () => undefined,
          // One object per page, to go through the pages as R2 hands them.
          list: async ({ prefix, cursor }: { prefix: string; cursor?: string }) => {
            const keys = Object.keys(R2).filter((k) => k.startsWith(prefix));
            const at = cursor ? Number(cursor) : 0;
            const truncated = at + 1 < keys.length;
            return {
              objects: keys.slice(at, at + 1).map((key) => ({ key })),
              truncated,
              cursor: truncated ? String(at + 1) : undefined,
            };
          },
        },
      },
    };
  },
}));

vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: { id: 'reader-1' }, token: 'token' }),
  getSubscriptionPlan: () => hooks.plan,
}));

vi.mock('@/utils/usage', () => ({
  UsageStatsManager: {
    reserve: async (_u: string, type: string, amount: number, _p: string, cap: number) => {
      if (hooks.usageDown) return { status: 'error', total: 0 };
      const used = hooks.used[type] ?? 0;
      if (used + amount > cap) return { status: 'over', total: used };
      hooks.used[type] = used + amount;
      hooks.reserved.push({ type, amount });
      return { status: 'ok', total: used + amount };
    },
    release: async (_u: string, type: string, amount: number) => {
      hooks.used[type] = (hooks.used[type] ?? 0) - amount;
      hooks.released.push({ type, amount });
    },
    trackUsage: async (_u: string, type: string, chars: number) => {
      hooks.tracked.push({ type, chars });
    },
  },
}));

vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      // The owner's account, on which all readers' new sentences of our books
      // are counted together.
      if (table === 'admins_stats') {
        return {
          select: () => ({
            order: () => ({
              limit: () => ({ maybeSingle: async () => ({ data: { user_id: 'owner' } }) }),
            }),
          }),
        };
      }
      if (table !== 'plans') throw new Error(`unexpected table: ${table}`);
      return {
        select: () => ({ eq: () => ({ maybeSingle: async () => hooks.flag }) }),
      };
    },
  }),
}));

const { POST } = await import('@/app/api/fishaudio/tts/route');

const ask = (text = 'Bonjour à vous.', extra: Record<string, unknown> = {}) =>
  POST(
    new NextRequest('https://lisetlead.com/api/fishaudio/tts', {
      method: 'POST',
      body: JSON.stringify({
        text,
        reference_id: CLAIRE,
        format: 'mp3',
        mp3_bitrate: 128,
        ...extra,
      }),
    }),
  );

describe('premium voice allowance', () => {
  beforeEach(() => {
    process.env['FISHAUDIO_API_KEY'] = 'test-key';
    hooks.plan = 'plus';
    hooks.used = {};
    hooks.reserved = [];
    hooks.released = [];
    hooks.tracked = [];
    hooks.usageDown = false;
    hooks.flag = { data: null, error: null };
    hooks.fishCalls = [];
    hooks.fishStatus = 200;
    hooks.cached = false;
    hooks.withBucket = true;
    hooks.zone = 'monde';
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        hooks.fishCalls.push({
          model: (init.headers as Record<string, string>)['model']!,
          body: JSON.parse(String(init.body)),
        });
        return hooks.fishStatus === 200
          ? new Response(new Uint8Array([1, 2, 3]), { status: 200 })
          : new Response('busy', { status: hooks.fishStatus });
      }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks Fish Audio for the free model', async () => {
    expect((await ask()).status).toBe(200);
    expect(hooks.fishCalls.map((c) => c.model)).toEqual(['s2.1-pro-free']);
  });

  it('forwards only our voice and format, never what the reader adds', async () => {
    const res = await ask('Bonjour à vous.', {
      references: [{ audio: 'AAAA', text: 'cloned' }],
      format: 'wav',
      latency: 'balanced',
    });
    expect(res.status).toBe(200);
    expect(hooks.fishCalls[0]!.body).toEqual({
      text: 'Bonjour à vous.',
      reference_id: CLAIRE,
      format: 'mp3',
      mp3_bitrate: 128,
    });
  });

  it('refuses a voice that is not one of ours', async () => {
    expect((await ask('Bonjour.', { reference_id: 'someone-elses-voice' })).status).toBe(400);
    expect(hooks.fishCalls).toEqual([]);
  });

  it('lets a Plus reader listen about 2 hours a month', async () => {
    hooks.used['premium_voice_chars'] = 119_900;
    expect((await ask()).status).toBe(200);
    hooks.used['premium_voice_chars'] = 119_999;
    expect((await ask()).status).toBe(429);
  });

  it('gives about 1 hour a month at the Africa price', async () => {
    hooks.zone = 'afrique';
    hooks.used['premium_voice_chars'] = 59_900;
    expect((await ask()).status).toBe(200);
    hooks.used['premium_voice_chars'] = 59_999;
    expect((await ask()).status).toBe(429);
  });

  it('reserves before calling Fish and hands it back when Fish fails', async () => {
    hooks.fishStatus = 429;
    expect((await ask()).status).toBe(503);
    expect(hooks.reserved).toEqual([{ type: 'premium_voice_chars', amount: 15 }]);
    expect(hooks.released).toEqual([{ type: 'premium_voice_chars', amount: 15 }]);
  });

  it('refuses when the usage cannot be read (never lifts a cap)', async () => {
    hooks.usageDown = true;
    expect((await ask()).status).toBe(503);
    expect(hooks.fishCalls).toEqual([]);
  });

  it('serves a subscriber from the shared memory without counting it', async () => {
    hooks.used['premium_voice_chars'] = 999_999;
    hooks.cached = true;
    expect((await ask()).status).toBe(200);
    expect(hooks.reserved).toEqual([]);
  });

  it('lets an unlimited account listen past the cap', async () => {
    hooks.used['premium_voice_chars'] = 50_000_000;
    hooks.flag = { data: { voice_unlimited: true }, error: null };
    expect((await ask()).status).toBe(200);
    expect(hooks.tracked).toEqual([{ type: 'premium_voice_chars', chars: 15 }]);
  });

  it('keeps the cap when the flag cannot be read', async () => {
    hooks.used['premium_voice_chars'] = 50_000_000;
    hooks.flag = { data: null, error: { message: 'column does not exist' } };
    expect((await ask()).status).toBe(429);
  });

  it('keeps the free taste short', async () => {
    hooks.plan = 'free';
    hooks.used['premium_voice_chars'] = 2_400;
    expect((await ask('x'.repeat(200))).status).toBe(402);
  });

  it('counts a free reader’s sentence even when the memory has it', async () => {
    hooks.plan = 'free';
    hooks.cached = true;
    expect((await ask()).status).toBe(200);
    expect(hooks.reserved).toEqual([{ type: 'premium_voice_chars', amount: 15 }]);
    hooks.used['premium_voice_chars'] = 2_499;
    expect((await ask()).status).toBe(402);
  });

  it('gives every reader our books in Claire, outside the taste', async () => {
    hooks.plan = 'free';
    hooks.used['premium_voice_chars'] = 50_000;
    // Spacing and quotes may differ from the book's file: letters decide.
    expect((await ask('L’ami le lui a rendu avec ces seuls mots : "Ça marche."')).status).toBe(200);
    hooks.cached = true;
    expect((await ask('Note de l’éditeur.')).status).toBe(200);
    // Only the new sentence was counted, on our books' own bound and on all
    // readers' daily bound.
    expect(hooks.reserved.map((r) => r.type)).toEqual([
      'our_books_voice_chars',
      'our_books_new_chars_all_readers',
    ]);
  });

  it('stops new sentences of our books for everyone past the daily bound, memory still served', async () => {
    hooks.plan = 'free';
    hooks.used['our_books_new_chars_all_readers'] = 199_990;
    const res = await ask('L’ami le lui a rendu avec ces seuls mots : "Ça marche."');
    expect(res.status).toBe(503);
    expect(hooks.fishCalls).toEqual([]);
    // The reader's own count is handed back.
    expect(hooks.used['our_books_voice_chars'] ?? 0).toBe(0);
    hooks.cached = true;
    const hit = await ask('Note de l’éditeur.');
    expect(hit.status).toBe(200);
    expect(hit.headers.get('X-Voice-Cache')).toBe('hit');
  });

  it('never tells whether another text was already read by someone', async () => {
    hooks.plan = 'plus';
    hooks.cached = true;
    const res = await ask('Une phrase d’un livre à moi.');
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Voice-Cache')).toBeNull();
  });

  it('gives our books in Mathieu too, every book whose text is in R2', async () => {
    hooks.plan = 'free';
    hooks.used['premium_voice_chars'] = 50_000;
    const res = await ask('Un par jour : lis-le, fais l’exercice.', { reference_id: MATHIEU });
    expect(res.status).toBe(200);
    // A book of the library, recognized by its text alone: no code names it.
    expect((await ask('Il avance, encore et encore.')).status).toBe(200);
    expect(hooks.fishCalls.map((c) => c.body['reference_id'])).toEqual([MATHIEU, CLAIRE]);
  });

  it('counts our books in any other voice like any other book', async () => {
    hooks.plan = 'free';
    hooks.used['premium_voice_chars'] = 2_490;
    expect((await ask('Note de l’éditeur.', { reference_id: CLEMENCE })).status).toBe(402);
    hooks.cached = true;
    hooks.used['premium_voice_chars'] = 0;
    expect((await ask('Note de l’éditeur.', { reference_id: CLEMENCE })).status).toBe(200);
    expect(hooks.reserved).toEqual([{ type: 'premium_voice_chars', amount: 18 }]);
  });

  it('serves our books from the memory without counting anything', async () => {
    hooks.plan = 'free';
    hooks.cached = true;
    hooks.used['premium_voice_chars'] = 50_000;
    hooks.used['our_books_voice_chars'] = 150_000;
    expect((await ask('Note de l’éditeur.', { reference_id: MATHIEU })).status).toBe(200);
    expect(hooks.reserved).toEqual([]);
    expect(hooks.fishCalls).toEqual([]);
  });

  it('bounds a new sentence of our books per reader', async () => {
    hooks.plan = 'free';
    hooks.used['our_books_voice_chars'] = 150_000;
    expect((await ask('Note de l’éditeur.')).status).toBe(429);
    expect(hooks.fishCalls).toEqual([]);
  });

  it('does not count a subscriber’s new sentence of our books against his hours', async () => {
    hooks.used['premium_voice_chars'] = 119_999;
    expect((await ask('Note de l’éditeur.')).status).toBe(200);
    expect(hooks.reserved).toEqual([
      { type: 'our_books_voice_chars', amount: 18 },
      { type: 'our_books_new_chars_all_readers', amount: 18 },
    ]);
  });

  it('lets the owner’s unlimited account make our books’ audio past the bound', async () => {
    hooks.plan = 'free';
    hooks.used['our_books_voice_chars'] = 150_000;
    hooks.flag = { data: { voice_unlimited: true }, error: null };
    expect((await ask('Note de l’éditeur.')).status).toBe(200);
    expect(hooks.reserved).toEqual([]);
    expect(hooks.tracked).toEqual([{ type: 'our_books_voice_chars', chars: 18 }]);
  });

  it('does not take another book for ours', async () => {
    hooks.plan = 'free';
    hooks.used['premium_voice_chars'] = 2_499;
    expect((await ask('Ça marche, dit-il, et il partit.')).status).toBe(402);
  });

  it('never takes a piece straddling two books for ours', async () => {
    hooks.plan = 'free';
    hooks.used['premium_voice_chars'] = 2_499;
    // The end of one book's text followed by the start of another's.
    expect((await ask('« Ça marche. » Ce guide')).status).toBe(402);
  });

  it('tells the reader which books are ours', async () => {
    const { GET } = await import('@/app/api/fishaudio/livres/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { hashes: string[]; voices: string[] };
    // Le Fonceur's fingerprint comes from public/catalogue/liste.json.
    expect(body.hashes).toEqual(
      ['0cc74beaac3ed1e4c96285d265ad12a8', 'hash-ca-marche', 'hash-guide'].sort(),
    );
    expect(body.voices).toEqual([CLAIRE, MATHIEU]);
  });

  it('refuses an oversized request body', async () => {
    expect((await ask('Bonjour.', { padding: 'x'.repeat(20_000) })).status).toBe(413);
  });
});
