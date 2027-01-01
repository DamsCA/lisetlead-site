import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The reading challenge's finished-book bonus (audit of 30 Nov 2026): an
// invented fingerprint earned +50 after five pinged minutes. Only a book the
// reader has counts now: in their library (books or files), or a Lis et Lead
// book they may open (Plus, or bought on its own).

const validateUserAndTokenMock = vi.fn();
const livreAcheteMock = vi.fn();
let plan = 'free';
let lignes: Array<Record<string, unknown>> = [];
let livresDuCompte: string[] = [];
let fichiersDuCompte: string[] = [];
const ajouts: Array<Record<string, unknown>> = [];

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
  getSubscriptionPlan: () => plan,
}));
vi.mock('@/libs/payment/stripe/livre', () => ({
  livreAchete: (...a: unknown[]) => livreAcheteMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const filtres: Record<string, unknown> = {};
      const resultat = () => {
        if (table === 'books') {
          return {
            data: livresDuCompte.includes(String(filtres['book_hash']))
              ? [{ book_hash: filtres['book_hash'] }]
              : [],
            error: null,
          };
        }
        if (table === 'files') {
          return {
            data: fichiersDuCompte.includes(String(filtres['book_hash']))
              ? [{ book_hash: filtres['book_hash'] }]
              : [],
            error: null,
          };
        }
        return { data: [], error: null };
      };
      // The round's rows: range(), then maybe eq('user_id'), then awaited.
      const lignesDuDefi = (): Promise<unknown> & { eq: () => unknown } =>
        Object.assign(Promise.resolve({ data: lignes, error: null }), { eq: lignesDuDefi });
      const q: Record<string, unknown> = {
        select: () => q,
        in: () => q,
        gte: () => q,
        lte: () => q,
        order: () => q,
        range: lignesDuDefi,
        limit: async () => resultat(),
        eq: (colonne: string, valeur: unknown) => {
          filtres[colonne] = valeur;
          return q;
        },
        insert: async (ligne: Record<string, unknown>) => {
          ajouts.push(ligne);
          return { error: null };
        },
      };
      return q;
    },
  }),
}));

import { POST } from '@/app/api/defi/livre/route';
import { aujourdhui, TYPE_MINUTES } from '@/libs/ouiread/defi';
import { CATALOGUE } from '@/libs/ouiread/catalogue';

const LIVRE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const DU_CATALOGUE = CATALOGUE[0]!;

const minutesSur = (hash: string, n: number) => {
  lignes = [
    {
      user_id: 'u1',
      usage_type: TYPE_MINUTES,
      usage_date: aujourdhui(),
      count: n,
      metadata: { parLivre: { [hash]: n } },
    },
  ];
};

const fini = async (livre: string) => {
  const res = await POST(
    new Request('https://lisetlead.com/api/defi/livre', {
      method: 'POST',
      headers: { authorization: 'Bearer jeton', 'content-type': 'application/json' },
      body: JSON.stringify({ livre }),
    }),
  );
  return { status: res.status, corps: (await res.json()) as Record<string, unknown> };
};

const le = (date: string) => vi.useFakeTimers({ now: new Date(date), toFake: ['Date'] });
afterEach(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  le('2027-01-10T10:00:00Z');
  plan = 'free';
  lignes = [];
  livresDuCompte = [];
  fichiersDuCompte = [];
  ajouts.length = 0;
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: { id: 'u1' }, token: 'jeton' });
  livreAcheteMock.mockReset().mockResolvedValue(false);
});

describe('POST /api/defi/livre', () => {
  it('gives nothing in the week before a round begins: everyone starts from zero', async () => {
    le('2027-01-07T23:00:00Z');
    minutesSur(LIVRE, 6);
    livresDuCompte = [LIVRE];
    expect((await fini(LIVRE)).corps).toEqual({ compte: false, raison: 'avant' });
    expect(ajouts).toHaveLength(0);
  });

  it('gives nothing for an invented fingerprint, even after five minutes on it', async () => {
    minutesSur(LIVRE, 6);
    expect(await fini(LIVRE)).toEqual({
      status: 200,
      corps: { compte: false, raison: 'inconnu' },
    });
    expect(ajouts).toHaveLength(0);
  });

  it('counts a book of the reader’s library (website push or welcome book)', async () => {
    minutesSur(LIVRE, 6);
    livresDuCompte = [LIVRE];
    expect((await fini(LIVRE)).corps).toEqual({ compte: true });
    expect(ajouts[0]).toMatchObject({ user_id: 'u1', count: 1, metadata: { livres: [LIVRE] } });
  });

  it('counts a book whose file the phone already sent to the account', async () => {
    minutesSur(LIVRE, 6);
    fichiersDuCompte = [LIVRE];
    expect((await fini(LIVRE)).corps).toEqual({ compte: true });
  });

  it('counts a Lis et Lead book only for a reader allowed to open it', async () => {
    minutesSur(DU_CATALOGUE.hash, 6);
    expect((await fini(DU_CATALOGUE.hash)).corps).toEqual({ compte: false, raison: 'inconnu' });
    livreAcheteMock.mockResolvedValue(true);
    expect((await fini(DU_CATALOGUE.hash)).corps).toEqual({ compte: true });
    expect(livreAcheteMock).toHaveBeenLastCalledWith('u1', DU_CATALOGUE.id);
    livreAcheteMock.mockResolvedValue(false);
    plan = 'plus';
    expect((await fini(DU_CATALOGUE.hash)).corps).toEqual({ compte: true });
  });

  it('still asks for five minutes read on the book first', async () => {
    minutesSur(LIVRE, 2);
    livresDuCompte = [LIVRE];
    expect((await fini(LIVRE)).corps).toEqual({ compte: false, raison: 'trop_court' });
    expect(ajouts).toHaveLength(0);
  });
});
