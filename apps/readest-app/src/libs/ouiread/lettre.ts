// The Sunday letter (owner's plan of 30 Nov 2026), sent only to the readers who
// ticked « nouvelles par e-mail » (api/nouvelles, app_metadata.nouvelles_email).
// Each letter carries a link that stops the news in one tap: it is signed with a
// server secret, so nobody can unsubscribe someone else.

const encodeur = new TextEncoder();

const base64url = (octets: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(octets)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const cle = async (secret: string) =>
  crypto.subtle.importKey(
    'raw',
    encodeur.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

/** The signature of « stop the news for this account ». */
export const signerDesinscription = async (userId: string, secret: string) =>
  base64url(
    await crypto.subtle.sign(
      'HMAC',
      await cle(secret),
      encodeur.encode(`desinscription:${userId}`),
    ),
  );

export const verifierDesinscription = async (userId: string, signature: string, secret: string) => {
  if (!userId || !signature || !secret) return false;
  const attendue = await signerDesinscription(userId, secret);
  if (attendue.length !== signature.length) return false;
  let ecart = 0;
  for (let i = 0; i < attendue.length; i++)
    ecart |= attendue.charCodeAt(i) ^ signature.charCodeAt(i);
  return ecart === 0;
};

/** The secret the links are signed with (already on the server, never sent out). */
export const secretLettre = () => process.env['SUPABASE_ADMIN_KEY'] ?? '';

export const lienDesinscription = async (site: string, userId: string, secret: string) =>
  `${site}/nouvelles/desinscription?u=${encodeURIComponent(userId)}&s=${await signerDesinscription(userId, secret)}`;

/**
 * A letter's id when the owner gives none: a fingerprint of its subject and
 * body, so the same letter sent again is recognised (api/nouvelles/envoyer).
 */
export const idDeLettre = async (objet: string, corps: string) => {
  const empreinte = await crypto.subtle.digest('SHA-256', encodeur.encode(`${objet}\n${corps}`));
  return Array.from(new Uint8Array(empreinte).slice(0, 8), (o) =>
    o.toString(16).padStart(2, '0'),
  ).join('');
};

const echapper = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * The letter around its body: « {pseudo} » becomes the reader's pseudo (or
 * nothing), and the footer says why the reader gets it and how to stop.
 */
export const habillerLettre = ({
  corps,
  pseudo,
  desinscription,
}: {
  corps: string;
  pseudo: string | null;
  desinscription: string;
}) => {
  const html = corps.replace(/\s*\{pseudo\}/g, pseudo ? ` ${echapper(pseudo)}` : '');
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#faf6ee;font-family:Helvetica,Arial,sans-serif;color:#101728">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<p style="margin:0 0 20px;font-size:15px;font-weight:bold;color:#101728">Lis et Lead</p>
<div style="background:#ffffff;border-radius:20px;padding:26px 22px;font-size:16px;line-height:1.55">${html}</div>
<p style="margin:22px 4px 0;font-size:12px;line-height:1.5;color:#6b7280">Vous recevez cette lettre parce que vous avez accepté les nouvelles de Lis et Lead. <a href="${desinscription}" style="color:#6b7280">Ne plus recevoir les nouvelles</a>.</p>
</div></body></html>`;
};

// An address proven to be the reader's own (audit of 2 Dec 2026): new accounts
// are confirmed automatically, so anyone could open an account with someone
// else's address, tick yes, and have our letter sent to that person. Proven:
// signed in with Google or Apple (they checked the address), or confirmed by
// the reader from a link we sent (nouvelles_email.confirme).
export const adresseProuvee = (meta: {
  provider?: unknown;
  providers?: unknown;
  nouvelles_email?: { confirme?: unknown };
}) => {
  const providers = [
    ...(Array.isArray(meta.providers) ? meta.providers : []),
    meta.provider,
  ].filter((p): p is string => typeof p === 'string');
  return (
    providers.includes('google') ||
    providers.includes('apple') ||
    meta.nouvelles_email?.confirme === true
  );
};
