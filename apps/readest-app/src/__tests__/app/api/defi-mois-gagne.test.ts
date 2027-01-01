import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The month of Plus won at the reading challenge (api/defi/bilan/mois): given to every
// reader who has the ten days, all at once, once the round is over, never twice; it ends
// by itself, and takes nothing away from anybody (no trial, no subscription).

type Ligne = Record<string, unknown>;
const lecteur = vi.fn();
let base: Record<string, Ligne[]> = {};
let panne = '';
const LUI = 'lui';

vi.mock('js-md5', () => ({
  md5: (id: string) => (id === 'lui' ? '4ec47577f2857f9b7218788210489e3e' : `md5-${id}`),
}));
vi.mock('@/utils/access', () => ({ validateUserAndToken: (...a: unknown[]) => lecteur(...a) }));
vi.mock('@/libs/ouiread/bilanDefi', async (original) => ({
  ...(await original<typeof import('@/libs/ouiread/bilanDefi')>()),
  BILANS_VALIDES: new Set(['2027-01']),
}));
// The tables in memory, with the filters the routes put on them.
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const filtres: Array<(l: Ligne) => boolean> = [];
      const filtre =
        (garde: (valeur: unknown, attendu: never) => boolean) => (c: string, v: never) => {
          filtres.push((l) => garde(l[c], v));
          return q;
        };
      const lues = () =>
        panne === table
          ? { data: null, error: { message: 'panne' } }
          : { data: (base[table] ?? []).filter((l) => filtres.every((f) => f(l))), error: null };
      const q: Record<string, unknown> = {
        select: () => q,
        order: () => q,
        is: () => q,
        limit: () => q,
        eq: filtre((a, b) => a === b),
        neq: filtre((a, b) => a !== b),
        gt: filtre((a, b) => String(a) > String(b)),
        gte: filtre((a, b) => String(a) >= String(b)),
        lte: filtre((a, b) => String(a) <= String(b)),
        in: filtre((a, b: unknown[]) => b.includes(a)),
        like: filtre((a, b: string) => String(a).startsWith(b.replace(/%$/, ''))),
        range: async () => lues(),
        maybeSingle: async () => {
          const { data, error } = lues();
          return { data: data?.[0] ?? null, error };
        },
        upsert: async (lignes: Ligne[], o: { onConflict: string; ignoreDuplicates: boolean }) => {
          if (panne === `${table}:ecrire`) return { error: { message: 'panne' } };
          expect(o).toEqual({ onConflict: 'platform,original_id', ignoreDuplicates: true });
          const cle = (l: Ligne) => `${l['platform']} ${l['original_id']}`;
          const la = new Set(base[table]!.map(cle));
          base[table]!.push(...lignes.filter((l) => !la.has(cle(l))));
          return { error: null };
        },
        // biome-ignore lint/suspicious/noThenProperty: the database's own way to answer.
        then: (suivre: (r: unknown) => unknown) => {
          const r = lues();
          return suivre({ ...r, count: r.data?.length ?? null });
        },
      };
      return q;
    },
    auth: {
      admin: {
        listUsers: async () => ({ data: { users: base['comptes'] }, error: null }),
        getUserById: async (id: string) => ({
          data: { user: base['comptes']!.find((c) => c['id'] === id) },
        }),
        updateUserById: async (id: string, valeur: Ligne) => {
          Object.assign(base['comptes']!.find((c) => c['id'] === id)!, valeur);
          return { error: null };
        },
      },
    },
  }),
}));

import { viderCacheClassement } from '@/app/api/defi/cache';
import { GET as STORY } from '@/app/api/defi/bilan/route';
import { GET, POST } from '@/app/api/defi/bilan/mois/route';
import { POST as ECRIRE } from '@/app/api/defi/bilan/messages/route';
import { TYPE_MINUTES } from '@/libs/ouiread/defi';
import { dernierJourDuMois, PRODUIT_GAGNE, unMoisApres } from '@/libs/ouiread/moisGagne';
import { zoneAbonne } from '@/libs/ouiread/zoneAbonne';
import { etatEssai } from '@/libs/payment/stripe/server';

/** `n` days of 15 minutes from 8 January on. */
const lit = (id: string, n: number, minutes = 15) =>
  Array.from({ length: n }, (_, i) => ({
    user_id: id,
    usage_type: TYPE_MINUTES,
    usage_date: `2027-01-${String(8 + i).padStart(2, '0')}`,
    count: minutes,
    metadata: null,
  }));
const le = (date: string) => vi.setSystemTime(new Date(date));
const connecte = (id: string | null) =>
  lecteur.mockResolvedValue({ user: id ? { id, email: `${id}@exemple.fr` } : null });
const poste = async (corps: unknown, route = POST) => {
  const r = await route(
    new Request('https://lisetlead.com/x', { method: 'POST', body: JSON.stringify(corps) }),
  );
  return { statut: r.status, ...(await r.json()) };
};
const monMois = async (id: string) => {
  connecte(id);
  return (await GET(new Request('https://lisetlead.com/api/defi/bilan/mois'))).json();
};
const etats = (r: { resultats: Array<{ pseudo: string; etat: string }> }) =>
  Object.fromEntries(r.resultats.map((l) => [l.pseudo, l.etat]));
const mois = () => base['store_subscriptions']!.filter((l) => l['product_id'] === PRODUIT_GAGNE);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  le('2027-02-01T05:00:00Z');
  viderCacheClassement();
  connecte(LUI);
  panne = '';
  const ids = [LUI, 'dix', 'vingt', 'neuf', 'abonne', 'essai'];
  base = {
    admins_stats: [{ user_id: LUI }],
    usage_stats: [
      ...lit(LUI, 24, 60),
      ...lit('dix', 10),
      ...lit('vingt', 20),
      ...lit('neuf', 9, 120),
      ...lit('abonne', 12),
      ...lit('essai', 11),
      // Ten days, but of 14 minutes.
      ...lit('presque', 10, 14),
    ],
    profiles: [...ids, 'presque'].map((id) => ({
      user_id: id,
      pseudo: `P-${id}`,
      avatar_version: null,
    })),
    plans: ids.map((id) => ({ id, plan: id === 'abonne' ? 'plus' : 'free' })),
    store_subscriptions: [
      {
        user_id: 'essai',
        platform: 'ios',
        original_id: '2000001',
        product_id: 'lisetlead.plus.mensuel',
        status: 'active',
        expires_at: '2027-02-04T10:00:00.000Z',
      },
    ],
    books: [],
    comptes: [...ids, 'presque'].map((id) => ({
      id,
      email: `${id}@exemple.fr`,
      email_confirmed_at: '2027-01-01',
      app_metadata: { provider: 'google', providers: ['google'], nouvelles_email: { oui: false } },
    })),
  };
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('the month won at the reading challenge', () => {
  it('lasts to the same day of the next month, everywhere on earth', () => {
    expect(['2027-02-01', '2027-01-31', '2027-12-15'].map(unMoisApres)).toEqual([
      '2027-03-01',
      '2027-02-28',
      '2028-01-15',
    ]);
  });

  it('is given by the owner alone, and not before the end', async () => {
    connecte('dix');
    expect((await poste({ manche: '2027-01', essai: false })).statut).toBe(403);
    connecte(null);
    expect((await poste({ manche: '2027-01', essai: false })).statut).toBe(401);
    connecte(LUI);
    le('2027-01-31T23:59:00Z');
    expect((await poste({ manche: '2027-01', essai: false })).statut).toBe(409);
    expect(mois()).toEqual([]);
  });

  it('is not given for a round that offers none', async () => {
    le('2027-03-01T05:00:00Z');
    expect((await poste({ manche: '2027-02', essai: false })).statut).toBe(409);
  });

  it('says who would receive it, and writes nothing, until told to', async () => {
    le('2027-01-20T05:00:00Z');
    base['usage_stats'] = base['usage_stats']!.filter(
      (l) => String(l['usage_date']) < '2027-01-20',
    );
    const r = await poste({ manche: '2027-01' });
    expect(r).toMatchObject({ essai: true, fin: '2027-03-01' });
    expect(etats(r)).toEqual({
      'P-vingt': 'à donner',
      'P-dix': 'à donner',
      'P-abonne': 'a déjà Plus : à régler à la main',
      'P-essai': 'a déjà Plus : à régler à la main',
    });
    expect(mois()).toEqual([]);
  });

  it('goes to everybody who has the ten days, and to nobody twice', async () => {
    const r = await poste({ manche: '2027-01', essai: false });
    expect(r).toMatchObject({ essai: false, fin: '2027-03-01', gagnants: 4 });
    expect(etats(r)).toEqual({
      'P-vingt': 'donné',
      'P-dix': 'donné',
      'P-abonne': 'a déjà Plus : à régler à la main',
      'P-essai': 'a déjà Plus : à régler à la main',
    });
    // What the token hook reads (ouiread-boutiques.sql), and the table accepts.
    expect(mois().map((l) => l['user_id'])).toEqual(['vingt', 'dix']);
    for (const l of mois()) {
      expect(l).toMatchObject({
        platform: 'android',
        status: 'active',
        expires_at: '2027-03-02T12:00:00.000Z',
        original_id: `defi:2027-01:${l['user_id']}`,
      });
    }
    le('2027-02-03T05:00:00Z');
    const encore = await poste({ manche: '2027-01', essai: false });
    expect(etats(encore)['P-dix']).toBe('déjà donné');
    expect(mois()).toHaveLength(2);
    expect(dernierJourDuMois(String(mois()[0]!['expires_at']))).toBe('2027-03-01');
  });

  it('is given to nobody while the base does not answer', async () => {
    for (const table of ['plans', 'store_subscriptions', 'store_subscriptions:ecrire']) {
      panne = table;
      expect((await poste({ manche: '2027-01', essai: false })).statut).toBe(503);
      expect(mois()).toEqual([]);
    }
  });

  it('tells its reader when it ends, and a subscriber nothing', async () => {
    await poste({ manche: '2027-01', essai: false });
    expect(await monMois('dix')).toEqual({ fin: '2027-03-01' });
    for (const autre of ['neuf', 'abonne', 'essai'])
      expect(await monMois(autre)).toEqual({ fin: null });
    // They subscribe before it ends: there is a subscription to manage again.
    base['store_subscriptions']!.push({
      user_id: 'dix',
      product_id: 'lisetlead.plus.mensuel',
      status: 'active',
      expires_at: '2027-03-10T10:00:00.000Z',
    });
    expect(await monMois('dix')).toEqual({ fin: null });
    le('2027-03-02T12:00:01Z');
    expect(await monMois('vingt')).toEqual({ fin: null });
  });
});

describe('what a month won leaves as it was', () => {
  beforeEach(async () => {
    await poste({ manche: '2027-01', essai: false });
  });

  it('the free trial, still theirs afterwards', async () => {
    expect(await etatEssai('dix')).toEqual({ essai: true, finEssai: null });
    // Somebody who already took one in a store has none left.
    expect(await etatEssai('essai')).toEqual({ essai: false, finEssai: null });
  });

  it('the whole of Plus, wherever they read', async () => {
    expect(await zoneAbonne('dix', 'CM')).toBe('monde');
    expect(await zoneAbonne('essai', 'CM')).toBe('afrique');
  });
});

describe('the end of the round', () => {
  const story = async (id: string, suite = '?manche=2027-01') => {
    connecte(id);
    return (await STORY(new Request(`https://lisetlead.com/api/defi/bilan${suite}`))).json();
  };

  it('tells the month once it is open, to its reader alone', async () => {
    expect((await story('dix')).moi).toMatchObject({
      mois: null,
      message: { titre: 'Vous avez gagné' },
    });
    connecte(LUI);
    await poste({ manche: '2027-01', essai: false });
    expect((await story('dix')).moi.mois).toEqual({ fin: '2027-03-01' });
    expect((await story('presque')).moi).toMatchObject({
      mois: null,
      message: { titre: 'Merci d’avoir participé' },
    });
  });

  it('shows him the screen before the end', async () => {
    le('2027-01-25T05:00:00Z');
    const d = await story(LUI, '?manche=2027-01&apercu=1&comme=2');
    expect(d.moi.mois).toEqual(d.moi.joursLus >= 10 ? { fin: '2027-03-01' } : null);
    const tous = await Promise.all(
      [1, 2, 3, 4, 5, 6].map((n) => story(LUI, `?manche=2027-01&apercu=1&comme=${n}`)),
    );
    expect(tous.filter((t) => t.moi.mois).map((t) => t.moi.pseudo)).toEqual(
      expect.arrayContaining(['P-vingt', 'P-dix']),
    );
    // Too few days, or an account that takes no prize.
    for (const t of tous) {
      if (['P-presque', 'P-neuf', 'P-lui'].includes(t.moi.pseudo)) expect(t.moi.mois).toBeNull();
    }
  });

  it('writes to the winners, whatever they said to the news, once the month is open', async () => {
    vi.stubEnv('RESEND_API_KEY', 'essai');
    vi.stubEnv('SUPABASE_ADMIN_KEY', 'essai');
    const partis: Array<{ to: string[]; subject: string; html: string }> = [];
    vi.stubGlobal('fetch', async (_u: string, o: { body: string }) => {
      partis.push(JSON.parse(o.body));
      return new Response('{}');
    });
    const avant = await poste({ manche: '2027-01', essai: false }, ECRIRE);
    expect(partis).toEqual([]);
    expect(avant.erreurs.join()).toContain('mois pas encore ouvert');
    await poste({ manche: '2027-01', essai: false });
    await poste({ manche: '2027-01', essai: false }, ECRIRE);
    // « dix », below the first three: no book, the month alone. « neuf » said no to the news.
    const dix = partis.find((p) => p.to[0] === 'dix@exemple.fr')!;
    expect(partis.map((p) => p.to[0])).not.toContain('neuf@exemple.fr');
    expect(dix.subject).toBe('Votre mois de Lis et Lead Plus est ouvert');
    expect(dix.html).toContain('jusqu’au 1er mars');
    expect(dix.html).toContain('vous avez gagné un mois de Lis et Lead Plus au défi lecture');
    expect(dix.html).not.toMatch(/Votre livre<|Ne plus recevoir/);
  }, 20_000);
});
