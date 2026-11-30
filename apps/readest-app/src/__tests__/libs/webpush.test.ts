// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  adresseValide,
  base64url,
  chiffrer,
  clePublique,
  depuisBase64url,
  jetonVapid,
  lireJwk,
} from '@/libs/ouiread/webpush';

// RFC 8291, Appendix A: the published example of an encrypted push message.
const RFC = {
  texte: 'When I grow up, I want to be a watermelon',
  serveurPrivee: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  serveurPublique:
    'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  lecteurPublique:
    'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  sel: 'DGv6ra1nlYgDCS1FRnbzlw',
  corps:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

const jwkDepuisPoint = (point: string, d?: string): JsonWebKey => {
  const octets = depuisBase64url(point);
  return {
    kty: 'EC',
    crv: 'P-256',
    x: base64url(octets.slice(1, 33)),
    y: base64url(octets.slice(33, 65)),
    ...(d ? { d } : {}),
  };
};

const hkdf = async (sel: Uint8Array, secret: Uint8Array, info: string | Uint8Array, n: number) => {
  const cle = await crypto.subtle.importKey('raw', new Uint8Array(secret), 'HKDF', false, [
    'deriveBits',
  ]);
  const i = typeof info === 'string' ? new TextEncoder().encode(info) : info;
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(sel), info: new Uint8Array(i) },
      cle,
      n * 8,
    ),
  );
};

// The browser's side, written apart from the module: what Chrome does on arrival.
const dechiffrer = async (corps: Uint8Array, lecteur: CryptoKeyPair, auth: Uint8Array) => {
  const sel = corps.slice(0, 16);
  const longueur = corps[20]!;
  const publiqueServeur = corps.slice(21, 21 + longueur);
  const chiffre = corps.slice(21 + longueur);
  const publiqueLecteur = new Uint8Array(await crypto.subtle.exportKey('raw', lecteur.publicKey));
  const serveur = await crypto.subtle.importKey(
    'raw',
    publiqueServeur,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  );
  const partage = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: 'ECDH', public: serveur } as EcdhKeyDeriveParams,
      lecteur.privateKey,
      256,
    ),
  );
  const info = new Uint8Array([
    ...new TextEncoder().encode('WebPush: info\0'),
    ...publiqueLecteur,
    ...publiqueServeur,
  ]);
  const ikm = await hkdf(auth, partage, info, 32);
  const cle = await hkdf(sel, ikm, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = await hkdf(sel, ikm, 'Content-Encoding: nonce\0', 12);
  const aes = await crypto.subtle.importKey('raw', cle, 'AES-GCM', false, ['decrypt']);
  const clair = new Uint8Array(
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, aes, chiffre),
  );
  expect(clair[clair.length - 1]).toBe(2);
  return new TextDecoder().decode(clair.slice(0, -1));
};

describe('web push', () => {
  it('gives the exact body of RFC 8291’s example', async () => {
    const privee = await crypto.subtle.importKey(
      'jwk',
      jwkDepuisPoint(RFC.serveurPublique, RFC.serveurPrivee),
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits'],
    );
    const publique = await crypto.subtle.importKey(
      'raw',
      depuisBase64url(RFC.serveurPublique),
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      [],
    );
    const corps = await chiffrer({ p256dh: RFC.lecteurPublique, auth: RFC.auth }, RFC.texte, {
      sel: depuisBase64url(RFC.sel),
      paire: { privateKey: privee, publicKey: publique },
    });
    expect(base64url(corps)).toBe(RFC.corps);
  });

  it('can be read back by the browser it was made for', async () => {
    const lecteur = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, [
      'deriveBits',
    ])) as CryptoKeyPair;
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const p256dh = base64url(
      new Uint8Array(await crypto.subtle.exportKey('raw', lecteur.publicKey)),
    );
    const message = JSON.stringify({ titre: 'Défi lecture', corps: 'Vos 15 minutes ? 📖' });
    const corps = await chiffrer({ p256dh, auth: base64url(auth) }, message);
    expect(await dechiffrer(corps, lecteur, auth)).toBe(message);
  });

  it('signs a VAPID token the public key verifies', async () => {
    const paire = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
      'sign',
      'verify',
    ])) as CryptoKeyPair;
    const jwk = lireJwk(JSON.stringify(await crypto.subtle.exportKey('jwk', paire.privateKey)))!;
    expect(jwk).not.toBeNull();
    const publique = clePublique(jwk);
    expect(depuisBase64url(publique)).toHaveLength(65);

    const jeton = await jetonVapid(
      jwk,
      'https://fcm.googleapis.com',
      'mailto:a@b.c',
      1_900_000_000,
    );
    const [entete, corps, signature] = jeton.split('.') as [string, string, string];
    expect(JSON.parse(new TextDecoder().decode(depuisBase64url(corps)))).toEqual({
      aud: 'https://fcm.googleapis.com',
      exp: 1_900_000_000,
      sub: 'mailto:a@b.c',
    });
    const verifiee = await crypto.subtle.importKey(
      'raw',
      depuisBase64url(publique),
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifiee,
      depuisBase64url(signature),
      new TextEncoder().encode(`${entete}.${corps}`),
    );
    expect(ok).toBe(true);
  });

  it('refuses a key that is not a full P-256 pair', () => {
    expect(lireJwk(undefined)).toBeNull();
    expect(lireJwk('pas du json')).toBeNull();
    expect(lireJwk(JSON.stringify({ kty: 'EC', crv: 'P-256', x: 'a', y: 'b' }))).toBeNull();
    expect(lireJwk(JSON.stringify({ kty: 'RSA', n: 'a', e: 'b', d: 'c' }))).toBeNull();
  });

  it('posts only to the browsers’ push services', () => {
    expect(adresseValide('https://fcm.googleapis.com/fcm/send/abc')).toBe(true);
    expect(adresseValide('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
    expect(adresseValide('https://web.push.apple.com/QOk')).toBe(true);
    expect(adresseValide('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
    expect(adresseValide('http://fcm.googleapis.com/fcm/send/abc')).toBe(false);
    expect(adresseValide('https://lisetlead.com/api/stats/resume')).toBe(false);
    expect(adresseValide('https://fcm.googleapis.com.evil.com/x')).toBe(false);
    expect(adresseValide('https://169.254.169.254/latest')).toBe(false);
    expect(adresseValide(42)).toBe(false);
  });
});
