import { beforeEach, describe, expect, it, vi } from 'vitest';

// The Plus checkout (api/stripe/checkout), audit of 30 Nov 2026: the page chooses
// neither the metadata nor a one-time price of the shared Stripe account, so a
// single book can only be bought through api/stripe/livre, at its own price.

const createSession = vi.fn();
const retrievePrice = vi.fn();
const validateUserAndTokenMock = vi.fn();
const zoneDuPaysMock = vi.fn();

vi.mock('@/libs/payment/stripe/server', () => ({
  ESSAI_JOURS: 7,
  etatEssai: async () => ({ essai: false }),
  paysDeLaRequete: async () => 'FR',
  getStripe: () => ({
    customers: { create: async () => ({ id: 'cus_1' }) },
    prices: {
      retrieve: (...a: unknown[]) => retrievePrice(...a),
      list: async () => ({ data: [] }),
    },
    checkout: { sessions: { create: (...a: unknown[]) => createSession(...a) } },
  }),
}));
vi.mock('@/libs/payment/stripe/zones', () => ({
  zoneDuPays: (...a: unknown[]) => zoneDuPaysMock(...a),
  zoneDuPrix: () => 'monde',
  deviseDuPays: () => null,
}));
vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => {
    const chaine = {
      select: () => chaine,
      eq: () => chaine,
      single: async () => ({ data: { stripe_customer_id: 'cus_1' } }),
      insert: async () => ({ error: null }),
    };
    return { from: () => chaine };
  },
}));

import { POST } from '@/app/api/stripe/checkout/route';

const requete = (body: unknown, origin: string | null = 'https://lisetlead.com') =>
  new Request('https://lisetlead.com/api/stripe/checkout', {
    method: 'POST',
    headers: {
      authorization: 'Bearer jeton',
      'content-type': 'application/json',
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify(body),
  });

const prix = (type: 'one_time' | 'recurring', plan?: string) => ({
  id: 'price_x',
  type,
  active: true,
  recurring: type === 'recurring' ? { interval: 'month' } : null,
  product: { id: 'prod_x', active: true, metadata: plan ? { plan } : {} },
});

beforeEach(() => {
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: { id: 'u1' }, token: 't' });
  createSession.mockReset().mockResolvedValue({ id: 'cs_1', client_secret: 's', url: 'u' });
  retrievePrice.mockReset();
  zoneDuPaysMock.mockReset().mockReturnValue('monde');
});

describe('POST /api/stripe/checkout', () => {
  it('never keeps the page’s metadata (no book unlocked from here)', async () => {
    retrievePrice.mockResolvedValue(prix('recurring', 'plus'));
    const res = await POST(
      requete({
        priceId: 'price_plus',
        metadata: { livre: 'le-fonceur', userId: 'autre' },
      }) as never,
    );
    expect(res.status).toBe(200);
    expect(createSession.mock.calls[0]![0].metadata).toEqual({ userId: 'u1' });
  });

  it('refuses a one-time price that is not a Lis et Lead purchase', async () => {
    retrievePrice.mockResolvedValue(prix('one_time'));
    const res = await POST(
      requete({ priceId: 'price_autre', planType: 'payment', metadata: { livre: 'x' } }) as never,
    );
    expect(res.status).toBe(400);
    expect(createSession).not.toHaveBeenCalled();
  });

  it('still sells a one-time product the account marks as a purchase', async () => {
    retrievePrice.mockResolvedValue(prix('one_time', 'purchase'));
    const res = await POST(requete({ priceId: 'price_achat', planType: 'purchase' }) as never);
    expect(res.status).toBe(200);
    expect(createSession.mock.calls[0]![0].mode).toBe('payment');
  });

  it('builds its links on lisetlead.com when the request has no origin', async () => {
    retrievePrice.mockResolvedValue(prix('recurring', 'plus'));
    const res = await POST(requete({ priceId: 'price_plus', embedded: false }, null) as never);
    expect(res.status).toBe(200);
    const session = createSession.mock.calls[0]![0];
    expect(session.success_url).toMatch(/^https:\/\/lisetlead\.com\/user\/subscription\/success/);
    expect(session.custom_text.submit.message).toContain('https://lisetlead.com/cgv');
  });

  // Owner's yes, 6 Dec 2026: no African reader's card was ever refused, they
  // left the payment page; the first one paid with his Wave Visa card.
  it('tells an African reader, above the button, that his Wave or Orange Money Visa card works', async () => {
    zoneDuPaysMock.mockReturnValue('afrique');
    retrievePrice.mockResolvedValue(prix('recurring', 'plus'));
    const res = await POST(requete({ priceId: 'price_plus' }) as never);
    expect(res.status).toBe(200);
    const message = createSession.mock.calls[0]![0].custom_text.submit.message as string;
    expect(
      message.startsWith(
        'Pas de carte bancaire ? Payez avec la carte Visa de votre appli Wave ou Orange Money. En vous abonnant',
      ),
    ).toBe(true);
  });

  it('says nothing of Wave or Orange Money outside Africa', async () => {
    retrievePrice.mockResolvedValue(prix('recurring', 'plus'));
    const res = await POST(requete({ priceId: 'price_plus' }) as never);
    expect(res.status).toBe(200);
    const message = createSession.mock.calls[0]![0].custom_text.submit.message as string;
    expect(message).not.toContain('Wave');
    expect(message.startsWith('En vous abonnant')).toBe(true);
  });
});
