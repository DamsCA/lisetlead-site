// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  accesFcmPour,
  assertionFcm,
  chargeApns,
  derDePem,
  envoyerApns,
  envoyerFcm,
  jetonApns,
  lireCleApns,
  lireCompteFcm,
  messageFcm,
  SUJET_APNS,
} from '@/libs/ouiread/pushnatif';
import { depuisBase64url } from '@/libs/ouiread/webpush';

const N = { titre: 'Lis et Lead', corps: 'Votre page du jour vous attend.', lien: '/defi' };

const pem = (der: ArrayBuffer) =>
  `-----BEGIN PRIVATE KEY-----\n${Buffer.from(der)
    .toString('base64')
    .replace(/(.{64})/g, '$1\n')}\n-----END PRIVATE KEY-----\n`;

const morceaux = (jwt: string) => {
  const [e, c, s] = jwt.split('.');
  const lire = (x: string) => JSON.parse(new TextDecoder().decode(depuisBase64url(x)));
  return {
    entete: lire(e!),
    charge: lire(c!),
    signe: new TextEncoder().encode(`${e}.${c}`),
    signature: depuisBase64url(s!),
  };
};

const reponse = (statut: number, corps: unknown) =>
  new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json' },
  });

afterEach(() => vi.unstubAllGlobals());

describe('Android: Firebase Cloud Messaging', async () => {
  const paire = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const compte = {
    project_id: 'lis-et-lead',
    client_email: 'firebase-adminsdk@lis-et-lead.iam.gserviceaccount.com',
    private_key: pem(await crypto.subtle.exportKey('pkcs8', paire.privateKey)),
  };

  it('reads the service account, and nothing else', () => {
    expect(lireCompteFcm(JSON.stringify({ ...compte, type: 'service_account' }))).toEqual(compte);
    expect(lireCompteFcm(undefined)).toBeNull();
    expect(lireCompteFcm('pas du json')).toBeNull();
    expect(lireCompteFcm(JSON.stringify({ ...compte, project_id: '../x' }))).toBeNull();
    expect(lireCompteFcm(JSON.stringify({ ...compte, private_key: 'x' }))).toBeNull();
  });

  it('asks Google for access with a request Google can verify', async () => {
    const jwt = await assertionFcm(compte, 1_800_000_000_000);
    const { entete, charge, signe, signature } = morceaux(jwt);
    expect(entete).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(charge).toEqual({
      iss: compte.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: 1_800_000_000,
      exp: 1_800_003_600,
    });
    expect(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', paire.publicKey, signature, signe)).toBe(
      true,
    );
  });

  it('gets the access token once, then keeps it', async () => {
    const appels: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      appels.push(url);
      expect(String(init.body)).toContain(
        'grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer',
      );
      return reponse(200, { access_token: 'acces-1', expires_in: 3599 });
    });
    expect(await accesFcmPour(compte, 1_900_000_000_000)).toBe('acces-1');
    expect(await accesFcmPour(compte, 1_900_000_600_000)).toBe('acces-1');
    expect(appels).toEqual(['https://oauth2.googleapis.com/token']);
  });

  it('sends a data message the app’s library shows, with the link to open', async () => {
    let envoye: { url: string; corps: unknown; auth: string } | null = null;
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      envoye = {
        url,
        corps: JSON.parse(String(init.body)),
        auth: new Headers(init.headers).get('authorization')!,
      };
      return reponse(200, { name: 'projects/lis-et-lead/messages/1' });
    });
    expect(await envoyerFcm(compte, 'acces-1', 'jeton-android', N)).toEqual({
      ok: true,
      statut: 200,
      expire: false,
    });
    expect(envoye!.url).toBe('https://fcm.googleapis.com/v1/projects/lis-et-lead/messages:send');
    expect(envoye!.auth).toBe('Bearer acces-1');
    expect(envoye!.corps).toEqual(messageFcm('jeton-android', N));
    const data = (envoye!.corps as ReturnType<typeof messageFcm>).message.data;
    expect(data).toEqual({
      title: N.titre,
      message: N.corps,
      body: '{"lien":"/defi"}',
      channelId: 'default',
    });
  });

  it('gives up phones Google says are gone, keeps the others', async () => {
    vi.stubGlobal('fetch', async () =>
      reponse(404, { error: { status: 'NOT_FOUND', details: [{ errorCode: 'UNREGISTERED' }] } }),
    );
    expect(await envoyerFcm(compte, 'a', 'j', N)).toMatchObject({
      ok: false,
      expire: true,
      raison: 'UNREGISTERED',
    });
    vi.stubGlobal('fetch', async () =>
      reponse(400, {
        error: {
          status: 'INVALID_ARGUMENT',
          message: 'The registration token is not a valid FCM registration token',
        },
      }),
    );
    expect(await envoyerFcm(compte, 'a', 'j', N)).toMatchObject({ ok: false, expire: true });
    vi.stubGlobal('fetch', async () => reponse(503, { error: { status: 'UNAVAILABLE' } }));
    expect(await envoyerFcm(compte, 'a', 'j', N)).toMatchObject({
      ok: false,
      expire: false,
      raison: 'UNAVAILABLE',
    });
  });
});

describe('iPhone: Apple Push Notification service', async () => {
  const paire = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
    'sign',
    'verify',
  ]);
  const cle = {
    p8: pem(await crypto.subtle.exportKey('pkcs8', paire.privateKey)),
    cleId: '6D22884AMJ',
    equipe: 'ABCDE12345',
  };
  const jeton = 'a1'.repeat(32);

  it('reads the key, and nothing else', () => {
    expect(lireCleApns(cle.p8, cle.cleId, cle.equipe)).toEqual(cle);
    expect(lireCleApns(undefined, cle.cleId, cle.equipe)).toBeNull();
    expect(lireCleApns(cle.p8, 'court', cle.equipe)).toBeNull();
    expect(lireCleApns(cle.p8, cle.cleId, undefined)).toBeNull();
    expect(derDePem(cle.p8).length).toBeGreaterThan(100);
  });

  it('signs a provider token Apple can verify, the same for the whole half-hour', async () => {
    const t = 1_800_000_000_000;
    const jwt = await jetonApns(cle, t + 60_000);
    const { entete, charge, signe, signature } = morceaux(jwt);
    expect(entete).toEqual({ alg: 'ES256', kid: '6D22884AMJ' });
    expect(charge).toEqual({ iss: 'ABCDE12345', iat: 1_800_000_000 });
    expect(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        paire.publicKey,
        signature,
        signe,
      ),
    ).toBe(true);
    expect(await jetonApns(cle, t + 1_700_000)).toBe(jwt);
    expect(await jetonApns(cle, t + 1_800_000)).not.toBe(jwt);
  });

  it('sends the alert to the app, with the link where the app reads its data', async () => {
    const appels: { url: string; entetes: Headers; corps: unknown }[] = [];
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      appels.push({
        url,
        entetes: new Headers(init.headers),
        corps: JSON.parse(String(init.body)),
      });
      return new Response(null, { status: 200 });
    });
    expect(await envoyerApns(cle, jeton, N)).toEqual({ ok: true, statut: 200, expire: false });
    expect(appels).toHaveLength(1);
    expect(appels[0]!.url).toBe(`https://api.push.apple.com/3/device/${jeton}`);
    expect(appels[0]!.entetes.get('apns-topic')).toBe(SUJET_APNS);
    expect(appels[0]!.entetes.get('apns-push-type')).toBe('alert');
    expect(appels[0]!.entetes.get('authorization')).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(appels[0]!.corps).toEqual(chargeApns(N));
    expect(chargeApns(N)).toEqual({
      aps: { alert: { title: N.titre, body: N.corps }, sound: 'default' },
      body: { lien: '/defi' },
    });
  });

  it('tries a development phone on the sandbox before giving it up', async () => {
    const hotes: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      hotes.push(new URL(url).hostname);
      return hotes.length === 1
        ? reponse(400, { reason: 'BadDeviceToken' })
        : new Response(null, { status: 200 });
    });
    expect(await envoyerApns(cle, jeton, N)).toMatchObject({ ok: true });
    expect(hotes).toEqual(['api.push.apple.com', 'api.sandbox.push.apple.com']);

    vi.stubGlobal('fetch', async () => reponse(400, { reason: 'BadDeviceToken' }));
    expect(await envoyerApns(cle, jeton, N)).toMatchObject({
      ok: false,
      expire: true,
      raison: 'BadDeviceToken',
    });
  });

  it('gives up phones Apple says are gone, keeps the others', async () => {
    vi.stubGlobal('fetch', async () => reponse(410, { reason: 'Unregistered' }));
    expect(await envoyerApns(cle, jeton, N)).toMatchObject({
      ok: false,
      expire: true,
      statut: 410,
    });
    vi.stubGlobal('fetch', async () => reponse(403, { reason: 'InvalidProviderToken' }));
    expect(await envoyerApns(cle, jeton, N)).toMatchObject({
      ok: false,
      expire: false,
      raison: 'InvalidProviderToken',
    });
  });
});
