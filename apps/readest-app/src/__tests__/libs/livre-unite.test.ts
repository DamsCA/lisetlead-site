import { beforeEach, describe, expect, it, vi } from 'vitest';

// libs/payment/stripe/livre.ts: which Stripe price sells a single book, and which
// books a reader bought (30 Nov 2026).

const listPrices = vi.fn();
let lignes: Array<{ metadata: Record<string, unknown> | null }> = [];
const filtres: unknown[][] = [];

vi.mock('@/libs/payment/stripe/server', () => ({
  getStripe: () => ({ prices: { list: (...a: unknown[]) => listPrices(...a) } }),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => {
    const noter = (...a: unknown[]) => {
      filtres.push(a);
    };
    const chaine = {
      select: () => chaine,
      eq: (...a: unknown[]) => {
        noter('eq', ...a);
        return chaine;
      },
      in: (...a: unknown[]) => {
        noter('in', ...a);
        return chaine;
      },
      not: (...a: unknown[]) => {
        noter('not', ...a);
        return Promise.resolve({ data: lignes, error: null });
      },
    };
    return { from: () => chaine };
  },
}));

import { livreAchete, livresAchetes, prixLivre } from '@/libs/payment/stripe/livre';

beforeEach(() => {
  listPrices.mockReset();
  lignes = [];
  filtres.length = 0;
});

describe('prixLivre', () => {
  it('takes the price of the product tagged achat=livre, nothing else', async () => {
    listPrices.mockResolvedValue({
      data: [
        {
          id: 'price_autre',
          unit_amount: 4900,
          currency: 'eur',
          product: { active: true, metadata: {} },
        },
        {
          id: 'price_vieux',
          unit_amount: 199,
          currency: 'eur',
          product: { active: false, metadata: { achat: 'livre' } },
        },
        {
          id: 'price_livre',
          unit_amount: 299,
          currency: 'eur',
          product: { active: true, metadata: { achat: 'livre' } },
        },
      ],
    });
    expect(await prixLivre()).toEqual({ priceId: 'price_livre', montant: 299, devise: 'eur' });
    expect(listPrices.mock.calls[0]![0]).toMatchObject({ active: true, type: 'one_time' });
  });

  it('is null while no such product exists: nothing is sold', async () => {
    listPrices.mockResolvedValue({ data: [] });
    expect(await prixLivre()).toBeNull();
  });
});

describe('livresAchetes', () => {
  it('lists each paid book once, from the reader’s completed payments', async () => {
    lignes = [
      { metadata: { achat: 'livre', livre: 'le-fonceur' } },
      { metadata: { livre: 'le-fonceur' } },
      { metadata: { livre: 'la-memoire' } },
      { metadata: null },
    ];
    expect(await livresAchetes('u1')).toEqual(['le-fonceur', 'la-memoire']);
    expect(filtres).toContainEqual(['eq', 'user_id', 'u1']);
    expect(filtres).toContainEqual(['in', 'status', ['completed', 'succeeded']]);
    expect(await livreAchete('u1', 'la-memoire')).toBe(true);
    expect(await livreAchete('u1', 'le-jeu-de-la-vie')).toBe(false);
  });
});
