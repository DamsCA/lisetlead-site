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
/** The later period of this subscription that is already recorded, if any. */
let suite: { expires_at: string } | null = null;
const cherche = (): Record<string, unknown> => {
  const garde =
    (nom: string) =>
    (...a: unknown[]) => {
      filtres.push([nom, ...a]);
      return cherche();
    };
  return {
    eq: garde('eq'),
    gt: garde('gt'),
    maybeSingle: async () => ({ data: suite, error: null }),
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

const demande = () =>
  POST(
    new Request('https://lisetlead.com/api/store/verify', {
      method: 'POST',
      headers: { authorization: 'Bearer x' },
      body: JSON.stringify({ platform: 'ios', transactionId: '2000001' }),
    }),
  );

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
  suite = null;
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
    suite = { expires_at: '2027-12-23T10:00:00+00:00' };
    const res = await demande();
    expect(await res.json()).toEqual({ plan: 'plus', expiresAt: suite.expires_at });
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('never shortens Plus either, while that earlier period still lasts', async () => {
    finPeriode = 3_600_000;
    suite = { expires_at: '2027-12-23T10:00:00+00:00' };
    const res = await demande();
    expect(await res.json()).toEqual({ plan: 'plus', expiresAt: suite.expires_at });
    expect(enregistre).not.toHaveBeenCalled();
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

// The app of a reader who took Plus with another phone tells the end of the free
// days by this. It must never move a subscription to whoever asks.
describe('what an account has in the stores', () => {
  const demander = () =>
    GET(
      new Request('https://lisetlead.com/api/store/verify', {
        headers: { authorization: 'Bearer x' },
      }),
    );

  it('says since when, and until when; only what is theirs and goes on', async () => {
    const [depuis, fin] = ['2026-12-23T10:00:00+00:00', '2026-12-30T10:00:00+00:00'];
    lignes = { data: [{ created_at: depuis, expires_at: fin }], error: null };
    const res = await demander();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ abonnements: [{ depuis, fin }] });
    expect(filtres).toEqual([
      ['eq', 'user_id', moi],
      ['eq', 'status', 'active'],
      ['gt', 'expires_at', expect.stringMatching(/^20\d\d-/)],
    ]);
    expect(enregistre).not.toHaveBeenCalled();
  });

  it('nobody signed in, or a table that does not answer: says so', async () => {
    lignes = { data: null, error: { message: 'down' } };
    expect((await demander()).status).toBe(503);
    qui = null;
    expect((await demander()).status).toBe(401);
  });
});
