import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// Lis et Lead Plus bought in TestFlight (27 Nov 2026): Apple's sandbox holds the
// purchase, and production answers 401 until the app is live on the App Store.

const moi = '11111111-1111-4111-8111-111111111111';
const parti = '22222222-2222-4222-8222-222222222222';
const encore = '33333333-3333-4333-8333-333333333333';

const enregistre = vi.fn(async (_row: Record<string, unknown>) => ({ error: null }));
/** Who asks, and what the table answers to a reading of several rows. */
let qui: string | null = moi;
let lignes: { data: unknown[] | null; error: unknown } = { data: [], error: null };
const filtres: unknown[][] = [];
/** This subscription, as it is recorded already; none by default. */
type Ligne = { user_id: string; status: string; expires_at: string };
let ligne: Ligne | null = null;
let lecture: { message: string } | null = null;
const enCours = (user_id: string, expires_at = '2027-12-23T10:00:00+00:00'): Ligne => ({
  user_id,
  status: 'active',
  expires_at,
});
const cherche = (): Record<string, unknown> => {
  const garde =
    (nom: string) =>
    (...a: unknown[]) => {
      filtres.push([nom, ...a]);
      return cherche();
    };
  return {
    eq: garde('eq'),
    neq: garde('neq'),
    gt: garde('gt'),
    maybeSingle: async () => ({ data: ligne, error: lecture }),
    // Awaited as it is: every row.
    // biome-ignore lint/suspicious/noThenProperty: the database's own way to answer.
    then: (suivre: (r: typeof lignes) => unknown) => suivre(lignes),
  };
};
const comptes = new Set([moi, encore]);

vi.mock('@/utils/access', () => ({
  validateUserAndToken: async () => ({ user: qui ? { id: qui } : null }),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({ upsert: enregistre, select: cherche }),
    auth: {
      admin: {
        getUserById: async (id: string) =>
          comptes.has(id)
            ? { data: { user: { id } }, error: null }
            : { data: { user: null }, error: { status: 404, message: 'User not found' } },
      },
    },
  }),
}));

/** The welcome books, asked for a subscriber who may never have opened the library. */
const livresDonnes = vi.hoisted(() => vi.fn(async (_compte: string) => ({})));
vi.mock('@/libs/ouiread/welcomeGift', () => ({ giveBooksToNewAccount: livresDonnes }));

import { GET, POST } from '@/app/api/store/verify/route';

const b64 = (o: unknown) =>
  btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

let finPeriode = 86_400_000;
const transaction = (owner?: string) =>
  `${b64({ alg: 'ES256' })}.${b64({
    bundleId: 'com.lisetlead.app',
    productId: 'lisetlead.plus.mensuel',
    transactionId: '2000001',
    originalTransactionId: '2000001',
    expiresDate: Date.now() + finPeriode,
    environment: 'Sandbox',
    ...(owner ? { appAccountToken: owner } : {}),
  })}.sig`;

// What Apple answers: production refuses (401), the sandbox has the purchase.
const apple = (owner?: string, sandbox = 200) =>
  vi.fn(async (url: string) => {
    if (url.includes('storekit-sandbox')) {
      return sandbox === 200
        ? Response.json({ signedTransactionInfo: transaction(owner) })
        : new Response('', { status: sandbox });
    }
    return new Response('', { status: 401 });
  });

const demande = (plus: object = {}) =>
  POST(
    new Request('https://lisetlead.com/api/store/verify', {
      method: 'POST',
      headers: { authorization: 'Bearer x' },
      body: JSON.stringify({ platform: 'ios', transactionId: '2000001', ...plus }),
    }),
  );
/** Google's key, with which the server asks for its own access. */
const cleGoogle = async () => {
  const rsa = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign'],
  );
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', rsa.privateKey));
  let bin = '';
  for (const b of der) bin += String.fromCharCode(b);
  process.env['GOOGLE_PLAY_SERVICE_ACCOUNT'] = JSON.stringify({
    client_email: 'x@y',
    private_key: `-----BEGIN PRIVATE KEY-----\n${btoa(bin)}\n-----END PRIVATE KEY-----`,
  });
};

beforeAll(async () => {
  const cle = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
  ]);
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', cle.privateKey));
  let s = '';
  for (const b of der) s += String.fromCharCode(b);
  process.env['APPLE_IAP_ISSUER_ID'] = 'emetteur';
  process.env['APPLE_IAP_KEY_ID'] = 'CLE';
  process.env['APPLE_IAP_PRIVATE_KEY'] =
    `-----BEGIN PRIVATE KEY-----\n${btoa(s)}\n-----END PRIVATE KEY-----`;
});

beforeEach(() => {
  enregistre.mockClear();
  ligne = null;
  lecture = null;
  finPeriode = 86_400_000;
  qui = moi;
  lignes = { data: [], error: null };
  filtres.length = 0;
});

describe('a TestFlight purchase', () => {
  it('is found in the sandbox when production refuses with 401', async () => {
    vi.stubGlobal('fetch', apple(moi));
    const res = await demande();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ plan: 'plus' });
    expect(enregistre.mock.calls[0]?.[0]).toMatchObject({ user_id: moi, environment: 'Sandbox' });
  });

  it('is unknown, not refused, when neither server has it', async () => {
    vi.stubGlobal('fetch', apple(moi, 404));
    const res = await demande();
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ error: 'APPLE_UNKNOWN_TRANSACTION' });
  });

  it('still fails loudly when Apple refuses everywhere', async () => {
    vi.stubGlobal('fetch', apple(moi, 401));
    const res = await demande();
    // Apple refusing our own key is not a refused payment.
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: 'APPLE_401' });
  });
});

describe('an earlier period of a subscription that went on since', () => {
  beforeEach(() => {
    finPeriode = -86_400_000;
    vi.stubGlobal('fetch', apple());
  });

  it('never closes Plus', async () => {
    ligne = enCours(moi);
    const res = await demande();
    expect(await res.json()).toEqual({ plan: 'plus', expiresAt: ligne.expires_at });
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('never shortens Plus either, while that earlier period still lasts', async () => {
    finPeriode = 3_600_000;
    ligne = enCours(moi);
    const res = await demande();
    expect(await res.json()).toEqual({ plan: 'plus', expiresAt: ligne.expires_at });
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('asked for by somebody else, goes to them for as long as it lasts', async () => {
    ligne = enCours(encore);
    const res = await demande();
    expect(await res.json()).toEqual({ plan: 'plus', expiresAt: ligne.expires_at });
    expect(enregistre.mock.calls[0]?.[0]).toMatchObject({
      user_id: moi,
      status: 'active',
      expires_at: ligne.expires_at,
    });
  });

  it('is recorded as over when there is nothing after it', async () => {
    const res = await demande();
    expect(await res.json()).toMatchObject({ plan: 'free' });
    expect(enregistre.mock.calls[0]?.[0]).toMatchObject({ status: 'expired' });
  });
});

describe('Apple or Google out of reach (audit of 30 Nov 2026)', () => {
  it('answers 503, not 402, when Apple is down', async () => {
    vi.stubGlobal('fetch', apple(moi, 503));
    const res = await demande();
    expect(res.status).toBe(503);
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('answers 503 when the network fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      }),
    );
    const res = await demande();
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ error: 'APPLE_UNREACHABLE' });
  });

  it('answers 503 when Google cannot be reached', async () => {
    await cleGoogle();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 500 })),
    );
    const res = await POST(
      new Request('https://lisetlead.com/api/store/verify', {
        method: 'POST',
        headers: { authorization: 'Bearer x' },
        body: JSON.stringify({ platform: 'android', purchaseToken: 'jeton' }),
      }),
    );
    expect(res.status).toBe(503);
    delete process.env['GOOGLE_PLAY_SERVICE_ACCOUNT'];
  });
});

describe('a purchase tied to another Lis et Lead account', () => {
  it('stays with that account while it exists', async () => {
    vi.stubGlobal('fetch', apple(encore));
    const res = await demande();
    expect(res.status).toBe(409);
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('follows its owner to the new account once the old one is deleted', async () => {
    vi.stubGlobal('fetch', apple(parti));
    const res = await demande();
    expect(res.status).toBe(200);
    expect(enregistre.mock.calls[0]?.[0]).toMatchObject({ user_id: moi });
  });
});

// One of the two readers of a phone pays, and the other one's app comes across that
// subscription in the phone's store (23 Dec 2026).
describe('a purchase that nobody asked for', () => {
  beforeEach(() => vi.stubGlobal('fetch', apple()));

  it('stays with the account that has it, also when it was renewed since', async () => {
    for (const fin of ['2027-12-23T10:00:00+00:00', '2026-01-01T10:00:00+00:00']) {
      ligne = enCours(encore, fin);
      const res = await demande({ keepOwner: true });
      expect(res.status).toBe(409);
    }
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('goes to who has the phone when nobody has it, or has it no more', async () => {
    for (const l of [null, enCours(moi, '2026-01-01T10:00:00+00:00')]) {
      ligne = l;
      expect((await demande({ keepOwner: true })).status).toBe(200);
    }
    ligne = { ...enCours(encore), status: 'expired' };
    expect((await demande({ keepOwner: true })).status).toBe(200);
    expect(enregistre.mock.calls.map(([l]) => l['user_id'])).toEqual([moi, moi, moi]);
  });

  it('is asked about again when we cannot tell whose it is', async () => {
    lecture = { message: 'down' };
    expect((await demande({ keepOwner: true })).status).toBe(503);
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('asked for, or just paid, it goes to who has the phone', async () => {
    ligne = enCours(encore, '2026-12-24T10:00:00+00:00');
    expect((await demande()).status).toBe(200);
    expect(enregistre.mock.calls[0]?.[0]).toMatchObject({ user_id: moi });
  });
});

// The app of a reader who took Plus with another phone tells the end of the free
// days by this. It must never move a subscription to whoever asks.
describe('the free trial an account is in', () => {
  const demander = () =>
    GET(
      new Request('https://lisetlead.com/api/store/verify', {
        headers: { authorization: 'Bearer x' },
      }),
    );
  const dans = (jours: number) => new Date(Date.now() + jours * 86_400_000).toISOString();
  const recu = (platform: string, original_id: string, jours: number) => ({
    platform,
    original_id,
    expires_at: dans(jours),
  });
  const fin = dans(5);
  const jws = (o: unknown) => `${b64({ alg: 'ES256' })}.${b64(o)}.sig`;
  /** The App Store, about the latest period of « 2000001 ». */
  const statut = (offre: string | undefined, renouvele: number) =>
    vi.fn(async (url: string) =>
      url.endsWith('/inApps/v1/subscriptions/2000001')
        ? Response.json({
            data: [
              {
                lastTransactions: [
                  { originalTransactionId: 'autre' },
                  {
                    originalTransactionId: '2000001',
                    signedTransactionInfo: jws({
                      expiresDate: Date.parse(fin),
                      ...(offre && { offerType: 1, offerDiscountType: offre }),
                    }),
                    signedRenewalInfo: jws({ autoRenewStatus: renouvele }),
                  },
                ],
              },
            ],
          })
        : new Response('', { status: 404 }),
    );
  /** Google Play, about the token « jeton ». */
  const google = (offerPhase: object | undefined, subscriptionState: string) =>
    vi.fn(async (url: string) =>
      url.includes('oauth2')
        ? Response.json({ access_token: 'a' })
        : Response.json({
            subscriptionState,
            lineItems: [{ productId: 'lisetlead_plus', expiryTime: fin, offerPhase }],
          }),
    );

  it('is said by the App Store: its end, and whether it was stopped', async () => {
    lignes = { data: [recu('ios', '2000001', 5)], error: null };
    for (const [renouvele, arrete] of [
      [1, false],
      [0, true],
    ] as const) {
      vi.stubGlobal('fetch', statut('FREE_TRIAL', renouvele));
      const res = await demander();
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ essai: { boutique: 'ios', fin, arrete } });
    }
    expect(livresDonnes).toHaveBeenCalledWith(moi);
    expect(filtres.slice(0, 4)).toEqual([
      ['eq', 'user_id', moi],
      ['eq', 'status', 'active'],
      // A month won at the reading challenge: no store is asked about it.
      ['neq', 'product_id', 'defi.mois'],
      ['gt', 'expires_at', expect.stringMatching(/^20\d\d-/)],
    ]);
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('also of who subscribed long ago, and has their first one now', async () => {
    // The App Store goes on with the number of the first purchase: the same line.
    const created_at = dans(-400);
    lignes = { data: [{ ...recu('ios', '2000001', 5), created_at }], error: null };
    vi.stubGlobal('fetch', statut('FREE_TRIAL', 1));
    expect(await (await demander()).json()).toEqual({
      essai: { boutique: 'ios', fin, arrete: false },
    });
  });

  it('is said by Google Play too', async () => {
    await cleGoogle();
    lignes = { data: [recu('android', 'jeton', 5)], error: null };
    vi.stubGlobal('fetch', google({ freeTrial: {} }, 'SUBSCRIPTION_STATE_ACTIVE'));
    expect(await (await demander()).json()).toEqual({
      essai: { boutique: 'android', fin, arrete: false },
    });
    vi.stubGlobal('fetch', google({ freeTrial: {} }, 'SUBSCRIPTION_STATE_CANCELED'));
    expect(await (await demander()).json()).toEqual({
      essai: { boutique: 'android', fin, arrete: true },
    });
    vi.stubGlobal('fetch', google({ basePrice: {} }, 'SUBSCRIPTION_STATE_ACTIVE'));
    expect(await (await demander()).json()).toEqual({ essai: null });
    delete process.env['GOOGLE_PLAY_SERVICE_ACCOUNT'];
  });

  it('is none for who has paid, and has a few days to go', async () => {
    lignes = { data: [recu('ios', '2000001', 5)], error: null };
    vi.stubGlobal('fetch', statut(undefined, 1));
    expect(await (await demander()).json()).toEqual({ essai: null });
  });

  it('is not even looked for in what goes on for a month or a year', async () => {
    const appels = statut('FREE_TRIAL', 1);
    vi.stubGlobal('fetch', appels);
    lignes = { data: [recu('ios', '2000001', 300)], error: null };
    expect(await (await demander()).json()).toEqual({ essai: null });
    expect(appels).not.toHaveBeenCalled();
  });

  it('a store out of reach is asked again; one that knows nothing of it has no trial', async () => {
    lignes = { data: [recu('ios', '2000001', 5)], error: null };
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 500 })),
    );
    expect((await demander()).status).toBe(503);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 404 })),
    );
    expect(await (await demander()).json()).toEqual({ essai: null });
  });

  it('nobody signed in, or a table that does not answer: says so', async () => {
    lignes = { data: null, error: { message: 'down' } };
    expect((await demander()).status).toBe(503);
    qui = null;
    expect((await demander()).status).toBe(401);
  });
});
