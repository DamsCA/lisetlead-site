import { beforeEach, describe, expect, it, vi } from 'vitest';

// A book of the Lis et Lead library bought on its own (api/stripe/livre and
// api/catalogue, 30 Nov 2026): the price is Stripe's, never the page's; a book
// is not sold twice; a free reader opens only the books he paid for.

const createSession = vi.fn();
const validateUserAndTokenMock = vi.fn();
const prixLivreMock = vi.fn();
const livreAcheteMock = vi.fn();
const livresAchetesMock = vi.fn();
let plan = 'free';

vi.mock('@/libs/payment/stripe/server', () => ({
  getStripe: () => ({
    checkout: { sessions: { create: (...a: unknown[]) => createSession(...a) } },
  }),
  clientStripe: async () => 'cus_1',
}));
vi.mock('@/libs/payment/stripe/livre', () => ({
  prixLivre: () => prixLivreMock(),
  livreAchete: (...a: unknown[]) => livreAcheteMock(...a),
  livresAchetes: (...a: unknown[]) => livresAchetesMock(...a),
}));
vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
  getSubscriptionPlan: () => plan,
}));
vi.mock('@/utils/r2', () => ({
  r2Storage: { getDownloadSignedUrl: async (_b: string, cle: string) => `https://r2/${cle}` },
}));

import { POST as acheter } from '@/app/api/stripe/livre/route';
import { GET as achats, POST as telecharger } from '@/app/api/catalogue/route';

const requete = (url: string, body?: unknown) =>
  new Request(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      authorization: 'Bearer jeton',
      'content-type': 'application/json',
      origin: 'https://lisetlead.com',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeEach(() => {
  plan = 'free';
  process.env['R2_BUCKET_NAME'] = 'seau';
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: { id: 'u1' }, token: 't' });
  createSession
    .mockReset()
    .mockResolvedValue({ id: 'cs_1', url: 'https://checkout.stripe.com/cs_1' });
  prixLivreMock
    .mockReset()
    .mockResolvedValue({ priceId: 'price_livre', montant: 299, devise: 'eur' });
  livreAcheteMock.mockReset().mockResolvedValue(false);
  livresAchetesMock.mockReset().mockResolvedValue([]);
});

describe('POST /api/stripe/livre', () => {
  it('opens a one-time payment at the Stripe price, stamped with the book', async () => {
    const res = await acheter(
      requete('https://lisetlead.com/api/stripe/livre', {
        id: 'le-fonceur',
        priceId: 'price_0',
      }) as never,
    );
    expect(res.status).toBe(200);
    expect((await res.json()).url).toBe('https://checkout.stripe.com/cs_1');
    const session = createSession.mock.calls[0]![0];
    expect(session.mode).toBe('payment');
    expect(session.line_items).toEqual([{ price: 'price_livre', quantity: 1 }]);
    expect(session.metadata).toEqual({ userId: 'u1', livre: 'le-fonceur' });
    expect(session.success_url).toContain('livre=le-fonceur');
    expect(session.custom_text.submit.message).toContain('« Le Fonceur »');
  });

  it('sells nothing without an account, for an unknown book, or while no price is set', async () => {
    validateUserAndTokenMock.mockResolvedValueOnce({ user: null, token: null });
    expect(
      (await acheter(requete('https://x/api/stripe/livre', { id: 'le-fonceur' }) as never)).status,
    ).toBe(403);
    expect(
      (await acheter(requete('https://x/api/stripe/livre', { id: 'inconnu' }) as never)).status,
    ).toBe(404);
    prixLivreMock.mockResolvedValueOnce(null);
    expect(
      (await acheter(requete('https://x/api/stripe/livre', { id: 'le-fonceur' }) as never)).status,
    ).toBe(404);
    expect(createSession).not.toHaveBeenCalled();
  });

  it('builds its addresses on lisetlead.com without an Origin, or with a foreign one', async () => {
    for (const origine of [null, 'https://ailleurs.example']) {
      createSession.mockClear();
      const res = await acheter(
        new Request('https://lisetlead.com/api/stripe/livre', {
          method: 'POST',
          headers: {
            authorization: 'Bearer jeton',
            'content-type': 'application/json',
            ...(origine ? { origin: origine } : {}),
          },
          body: JSON.stringify({ id: 'le-fonceur' }),
        }) as never,
      );
      expect(res.status).toBe(200);
      const session = createSession.mock.calls[0]![0];
      expect(session.success_url).toMatch(/^https:\/\/lisetlead\.com\/user\/subscription\/success/);
      expect(session.cancel_url).toBe('https://lisetlead.com/library');
      expect(session.custom_text.submit.message).toContain('(https://lisetlead.com/cgv)');
    }
  });

  it('never sells the same book twice to a reader', async () => {
    livreAcheteMock.mockResolvedValue(true);
    const res = await acheter(requete('https://x/api/stripe/livre', { id: 'le-fonceur' }) as never);
    expect(res.status).toBe(409);
    expect(createSession).not.toHaveBeenCalled();
  });
});

describe('/api/catalogue', () => {
  it('a free reader gets only the books he bought', async () => {
    expect(
      (await telecharger(requete('https://x/api/catalogue', { id: 'le-fonceur' }))).status,
    ).toBe(402);
    livreAcheteMock.mockResolvedValue(true);
    const res = await telecharger(requete('https://x/api/catalogue', { id: 'le-fonceur' }));
    expect(res.status).toBe(200);
    expect((await res.json()).url).toBe('https://r2/catalogue/le-fonceur.epub');
    expect(livreAcheteMock).toHaveBeenLastCalledWith('u1', 'le-fonceur');
  });

  it('a Plus reader gets every book, bought or not', async () => {
    plan = 'plus';
    const res = await telecharger(requete('https://x/api/catalogue', { id: 'le-fonceur' }));
    expect(res.status).toBe(200);
    expect(livreAcheteMock).not.toHaveBeenCalled();
  });

  it('lists the books a reader bought, none without an account', async () => {
    livresAchetesMock.mockResolvedValue(['le-fonceur']);
    expect(await (await achats(requete('https://x/api/catalogue'))).json()).toEqual({
      achetes: ['le-fonceur'],
    });
    validateUserAndTokenMock.mockResolvedValueOnce({ user: null, token: null });
    expect(await (await achats(requete('https://x/api/catalogue'))).json()).toEqual({
      achetes: [],
    });
  });
});
