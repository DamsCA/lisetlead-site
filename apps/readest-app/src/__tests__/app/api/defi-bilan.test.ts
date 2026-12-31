import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The end of a round (api/defi/bilan): nothing before its last day has passed and the
// owner has approved it; the organizer keeps his place without a book; each reader gets
// their own month, and nobody else's.

const lecteur = vi.fn();
const copie = vi.fn();
let lignes: Array<Record<string, unknown>> = [];
let livres: Array<{ user_id: string; book_hash: string }> = [];
let comptes: Array<Record<string, unknown>> = [];
const LUI = 'organisateur';

vi.mock('js-md5', () => ({
  md5: (id: string) => (id === 'organisateur' ? '4ec47577f2857f9b7218788210489e3e' : `md5-${id}`),
}));
vi.mock('@/utils/access', () => ({ validateUserAndToken: (...a: unknown[]) => lecteur(...a) }));
vi.mock('@/libs/ouiread/welcomeGift', () => ({ copyGift: (...a: unknown[]) => copie(...a) }));
vi.mock('@/libs/ouiread/bilanDefi', async (original) => ({
  ...(await original<typeof import('@/libs/ouiread/bilanDefi')>()),
  BILANS_VALIDES: new Set(['2026-12']),
  PRIX: {
    '2026-12': {
      titre: 'Un livre',
      auteur: 'Quelqu’un',
      exemplaires: ['1', '2', '3'].map((n) => ({ fichier: `prix-${n}`, hash: `hash-${n}` })),
    },
  },
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const filtre: Record<string, unknown> = {};
      const q: Record<string, unknown> = {
        select: () => q,
        gte: () => q,
        lte: () => q,
        order: () => q,
        is: () => q,
        in: (_c: string, ids: string[]) =>
          table === 'profiles'
            ? Promise.resolve({
                data: ids.map((id) => ({ user_id: id, pseudo: `P-${id}`, avatar_version: null })),
              })
            : q,
        eq: (c: string, v: unknown) => {
          filtre[c] = v;
          return q;
        },
        limit: async () => ({
          data: livres.filter(
            (l) => l.user_id === filtre['user_id'] && l.book_hash === filtre['book_hash'],
          ),
        }),
        maybeSingle: async () => ({ data: filtre['user_id'] === LUI ? { user_id: LUI } : null }),
        range: () => Promise.resolve({ data: lignes, error: null }),
      };
      return q;
    },
    auth: {
      admin: {
        listUsers: async () => ({ data: { users: comptes }, error: null }),
        getUserById: async (id: string) => ({
          data: { user: comptes.find((c) => c['id'] === id) },
        }),
        updateUserById: async (id: string, valeur: Record<string, unknown>) => {
          Object.assign(comptes.find((c) => c['id'] === id)!, valeur);
          return { error: null };
        },
      },
    },
  }),
}));

import { viderCacheClassement } from '@/app/api/defi/cache';
import { GET } from '@/app/api/defi/bilan/route';
import { POST as REMETTRE } from '@/app/api/defi/bilan/livres/route';
import { POST as ECRIRE } from '@/app/api/defi/bilan/messages/route';
import { LIVRES_JUSQU_A } from '@/libs/ouiread/bilanDefi';
import { TYPE_LIVRES, TYPE_MINUTES } from '@/libs/ouiread/defi';

const jourLu = (id: string, jour: string, count: number, usage_type: string = TYPE_MINUTES) => ({
  user_id: id,
  usage_type,
  usage_date: jour,
  count,
  metadata: null,
});
const demande = async (suite = '') =>
  (await GET(new Request(`https://lisetlead.com/api/defi/bilan${suite}`))).json();
const poste = (route: typeof REMETTRE, corps: unknown) =>
  route(
    new Request('https://lisetlead.com/x', { method: 'POST', body: JSON.stringify(corps) }),
  ).then(async (r) => ({ statut: r.status, ...(await r.json()) }));
const le = (date: string) => vi.setSystemTime(new Date(date));
const connecte = (id: string | null) =>
  lecteur.mockResolvedValue({ user: id ? { id, email: `${id}@exemple.fr` } : null });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // Whatever the owner chose for this round: each test says what it needs.
  delete LIVRES_JUSQU_A['2026-12'];
  le('2027-01-01T08:00:00Z');
  viderCacheClassement();
  connecte(null);
  copie.mockReset().mockImplementation(async (id: string, _b: string, cle: string) => {
    const book_hash = cle.replace('cadeaux/prix', 'hash');
    livres.push({ user_id: id, book_hash });
    return book_hash;
  });
  livres = [];
  lignes = [
    jourLu(LUI, '2026-12-10', 120),
    jourLu(LUI, '2026-12-11', 120),
    jourLu('a', '2026-12-01', 100),
    jourLu('a', '2026-12-02', 40),
    jourLu('b', '2026-12-03', 30),
    jourLu('b', '2026-12-03', 1, TYPE_LIVRES),
    jourLu('c', '2026-12-04', 60),
    jourLu('d', '2026-12-20', 6),
  ];
  comptes = [LUI, 'a', 'b', 'c', 'd'].map((id) => ({
    id,
    email: `${id}@exemple.fr`,
    email_confirmed_at: '2026-12-01',
    app_metadata: { provider: 'google', providers: ['google'], nouvelles_email: { oui: true } },
  }));
  vi.stubEnv('R2_BUCKET_NAME', 'livres');
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('GET /api/defi/bilan', () => {
  it('says nothing until the last day has passed', async () => {
    le('2026-12-31T23:59:00Z');
    expect(await demande('?manche=2026-12')).toEqual({ ouvert: false });
    // Not to a reader who asks for the owner's preview either.
    connecte('a');
    expect(await demande('?manche=2026-12&apercu=1')).toEqual({ ouvert: false });
    connecte(LUI);
    expect(await demande('?manche=2026-12&apercu=1')).toMatchObject({ ouvert: true });
  });

  it('says nothing of a round the owner has not approved', async () => {
    le('2027-02-01T08:00:00Z');
    expect(await demande()).toEqual({ ouvert: false });
  });

  it('gives the podium, and the books to the three readers behind the organizer', async () => {
    const d = await demande();
    expect(d).toMatchObject({ ouvert: true, enTete: true, participants: 5, livres: 1, moi: null });
    expect(
      d.podium.map((l: { pseudo: string; horsConcours: boolean }) => [l.pseudo, l.horsConcours]),
    ).toEqual([
      ['P-organisateur', true],
      ['P-a', false],
      ['P-b', false],
    ]);
    expect(d.gagnants.map((l: { pseudo: string }) => l.pseudo)).toEqual(['P-a', 'P-b', 'P-c']);
    // Public: neither an account's id nor its address, nor anybody's days.
    expect(JSON.stringify(d)).not.toMatch(/exemple\.fr|calendrier|md5-|user_id/);
  });

  it('stops the books at the place the owner chose, and tells the podium why', async () => {
    LIVRES_JUSQU_A['2026-12'] = 2;
    connecte('b');
    const d = await demande();
    expect(d.gagnants.map((l: { pseudo: string }) => l.pseudo)).toEqual(['P-a']);
    expect(d.moi).toMatchObject({ rang: 3, prix: null, message: { titre: 'Troisième place' } });
    expect(d.moi.message.texte).toContain('trop peu pour un livre');
  });

  it('gives each reader their own month, and the winner their book once it is there', async () => {
    connecte('d');
    const d = (await demande()).moi;
    expect(d).toMatchObject({ pseudo: 'P-d', minutes: 6, rang: 5, prix: null });
    expect(d.message.titre).toBe('Merci d’avoir participé');
    expect(d.calendrier).toHaveLength(34);
    connecte('b');
    expect((await demande()).moi.prix).toEqual({
      titre: 'Un livre',
      auteur: 'Quelqu’un',
      livre: null,
    });
    livres = [{ user_id: 'b', book_hash: 'hash-2' }];
    expect((await demande()).moi.prix.livre).toBe('hash-2');
  });

  it('shows « comme » to the owner only', async () => {
    connecte('a');
    expect((await demande('?manche=2026-12&apercu=1&comme=5')).moi.pseudo).toBe('P-a');
    connecte(LUI);
    expect((await demande('?manche=2026-12&apercu=1&comme=5')).moi.pseudo).toBe('P-d');
  });

  it('leaves the top of the library after a week', async () => {
    le('2027-01-08T08:00:00Z');
    expect((await demande()).enTete).toBe(false);
  });
});

describe('the prizes and the e-mails', () => {
  it('are refused to anybody else, and before the end', async () => {
    connecte('a');
    expect((await poste(REMETTRE, { manche: '2026-12', essai: false })).statut).toBe(403);
    connecte(LUI);
    le('2026-12-31T20:00:00Z');
    expect((await poste(REMETTRE, { manche: '2026-12', essai: false })).statut).toBe(409);
    expect(copie).not.toHaveBeenCalled();
  });

  it('put one copy in each winner’s library, once', async () => {
    connecte(LUI);
    const essai = await poste(REMETTRE, { manche: '2026-12' });
    expect(essai.resultats.map((r: { etat: string }) => r.etat)).toEqual(
      Array(3).fill('à remettre'),
    );
    expect(copie).not.toHaveBeenCalled();
    await poste(REMETTRE, { manche: '2026-12', essai: false });
    expect(copie.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['a', 'cadeaux/prix-1'],
      ['b', 'cadeaux/prix-2'],
      ['c', 'cadeaux/prix-3'],
    ]);
    const encore = await poste(REMETTRE, { manche: '2026-12', essai: false });
    expect(encore.resultats.map((r: { etat: string }) => r.etat)).toEqual(
      Array(3).fill('déjà remis'),
    );
    expect(copie).toHaveBeenCalledTimes(3);
  });

  it('write to the winners once they have their book, and to the others with their consent', async () => {
    vi.stubEnv('RESEND_API_KEY', 'essai');
    vi.stubEnv('SUPABASE_ADMIN_KEY', 'essai');
    const partis: Array<{ to: string[]; subject: string; html: string }> = [];
    vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => {
      partis.push(JSON.parse(o.body));
      return new Response('{}');
    });
    connecte(LUI);
    // « c » said no to the news: as a winner, the rules say an e-mail tells them.
    comptes.find((c) => c['id'] === 'c')!['app_metadata'] = { nouvelles_email: { oui: false } };
    livres = [
      { user_id: 'a', book_hash: 'hash-1' },
      { user_id: 'c', book_hash: 'hash-3' },
    ];
    const r = await poste(ECRIRE, { manche: '2026-12', essai: false });
    expect(partis.find((p) => p.to[0] === 'd@exemple.fr')!.subject).toBe(
      'Le défi de décembre est terminé : merci d’avoir participé',
    );
    expect(partis.map((p) => p.to[0]).sort()).toEqual([
      'a@exemple.fr',
      'c@exemple.fr',
      'd@exemple.fr',
    ]);
    expect(r.erreurs).toEqual(['3e : livre pas encore remis']);
    expect(partis.find((p) => p.to[0] === 'd@exemple.fr')!.html).toContain(
      '6\u00a0minutes de lecture',
    );
    // Never twice.
    await poste(ECRIRE, { manche: '2026-12', essai: false });
    expect(partis).toHaveLength(3);
  }, 20_000);
});
