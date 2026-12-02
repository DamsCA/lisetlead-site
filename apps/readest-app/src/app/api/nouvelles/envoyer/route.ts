import {
  habillerLettre,
  idDeLettre,
  lienDesinscription,
  secretLettre,
  adresseProuvee,
} from '@/libs/ouiread/lettre';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';

// Sends the Sunday letter (owner's plan, 30 Nov 2026) through Resend, to the
// readers who ticked « nouvelles par e-mail » and to them only. Owner's accounts
// only (admins_stats), and each sending is the owner's yes on the exact text
// (his rule: nothing goes out without it). « essai » sends it to the caller
// alone, to see it in a real mailbox first.
// POST { objet, corps (HTML, « {pseudo} » allowed), essai, lettre? }
//
// The real sending goes by batches (audit of 30 Nov 2026): a call serves
// PAR_APPEL readers at most (Cloudflare limits the requests one call may make:
// two per reader, the e-mail and the note below), and « restants » says how
// many are left: call again with the same text until it is 0 (/stats does).
// Each reader who got the letter keeps its id in app_metadata.lettre_recue
// (next to nouvelles_email), written before the e-mail goes, so a second call
// never sends it to them again. The letter's id is « lettre » when given,
// otherwise a fingerprint of its subject and body. Accounts whose e-mail
// address was never confirmed get nothing.

export const dynamic = 'force-dynamic';

const EXPEDITEUR = 'Lis et Lead <nouvelles@lisetlead.com>';
const REPONSES = 'contact@lisetlead.com';
const SITE = 'https://lisetlead.com';
const PAR_APPEL = 20;

type Destinataire = { id: string; email: string; app_metadata: Record<string, unknown> };
type Recue = { id?: string; le?: string };

/** The readers who said yes, with a confirmed address, who have not had this letter yet. */
const abonnes = async (admin: ReturnType<typeof createSupabaseAdminClient>, lettre: string) => {
  const liste: Destinataire[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    for (const u of data.users) {
      const meta = (u.app_metadata ?? {}) as {
        nouvelles_email?: { oui?: boolean };
        lettre_recue?: Recue;
      };
      if (meta.nouvelles_email?.oui !== true || !u.email || !u.email_confirmed_at) continue;
      if (!adresseProuvee(meta as Parameters<typeof adresseProuvee>[0])) continue;
      if (meta.lettre_recue?.id === lettre) continue;
      liste.push({ id: u.id, email: u.email, app_metadata: u.app_metadata ?? {} });
    }
    if (data.users.length < 1000) break;
  }
  return liste;
};

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return Response.json({ error: 'NOT_AUTHENTICATED' }, { status: 401 });
  const admin = createSupabaseAdminClient();
  const { data: autorise } = await admin
    .from('admins_stats')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!autorise) return Response.json({ error: 'FORBIDDEN' }, { status: 403 });

  const cle = process.env['RESEND_API_KEY'];
  if (!cle) return Response.json({ error: 'RESEND_API_KEY manquante' }, { status: 503 });
  const secret = secretLettre();
  if (!secret) return Response.json({ error: 'secret manquant' }, { status: 503 });

  const body = (await req.json().catch(() => null)) as {
    objet?: unknown;
    corps?: unknown;
    essai?: unknown;
    lettre?: unknown;
  } | null;
  const objet = typeof body?.objet === 'string' ? body.objet.trim() : '';
  const corps = typeof body?.corps === 'string' ? body.corps : '';
  if (!objet || !corps) return Response.json({ error: 'objet et corps requis' }, { status: 400 });
  const essai = body?.essai !== false;
  const lettre =
    typeof body?.lettre === 'string' && /^[\w.-]{1,40}$/.test(body.lettre)
      ? body.lettre
      : await idDeLettre(objet, corps);

  let tous: Destinataire[];
  if (essai) {
    tous = [{ id: user.id, email: user.email ?? '', app_metadata: {} }];
  } else {
    try {
      tous = await abonnes(admin, lettre);
    } catch {
      return Response.json(
        { error: 'La liste des lecteurs ne répond pas. Réessayez.' },
        { status: 503 },
      );
    }
  }
  const lot = tous.slice(0, PAR_APPEL);
  const { data: profils } = lot.length
    ? await admin
        .from('profiles')
        .select('user_id, pseudo')
        .in(
          'user_id',
          lot.map((d) => d.id),
        )
    : { data: [] };
  const pseudos = new Map(
    ((profils ?? []) as { user_id: string; pseudo: string | null }[]).map((p) => [
      p.user_id,
      p.pseudo,
    ]),
  );

  const noter = (d: Destinataire, recue: Recue | undefined) =>
    admin.auth.admin.updateUserById(d.id, {
      app_metadata: { ...d.app_metadata, lettre_recue: recue ?? null },
    });

  let envoyes = 0;
  let ecartes = 0;
  const erreurs: string[] = [];
  for (const d of lot) {
    if (!d.email) continue;
    if (!essai) {
      // The account read again just before: a reader who said no a moment ago
      // gets nothing, and the note never writes back an older consent.
      const { data: frais } = await admin.auth.admin.getUserById(d.id);
      const meta = frais?.user?.app_metadata as
        | { nouvelles_email?: { oui?: boolean }; lettre_recue?: Recue }
        | undefined;
      if (
        !meta ||
        meta.nouvelles_email?.oui !== true ||
        meta.lettre_recue?.id === lettre ||
        !adresseProuvee(meta as Parameters<typeof adresseProuvee>[0])
      ) {
        ecartes++;
        continue;
      }
      d.app_metadata = meta;
    }
    const avant = (d.app_metadata['lettre_recue'] ?? undefined) as Recue | undefined;
    if (!essai) {
      // Noted first: a second call running meanwhile skips this reader.
      const { error } = await noter(d, { id: lettre, le: new Date().toISOString() });
      if (error) {
        erreurs.push(`${d.id.slice(0, 8)}: note`);
        continue;
      }
    }
    const lien = await lienDesinscription(SITE, d.id, secret);
    const html = habillerLettre({ corps, pseudo: pseudos.get(d.id) ?? null, desinscription: lien });
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: EXPEDITEUR,
        to: [d.email],
        reply_to: REPONSES,
        subject: objet,
        html,
        headers: {
          // One-tap « unsubscribe » in mail apps (RFC 8058): POST to this address.
          'List-Unsubscribe': `<${lien.replace('/nouvelles/desinscription?', '/api/nouvelles/desinscrire?')}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    }).catch(() => null);
    if (r?.ok) envoyes++;
    else {
      erreurs.push(`${d.id.slice(0, 8)}: ${r ? r.status : 'réseau'}`);
      // Not sent: the reader stays to be served by the next call.
      if (!essai) await noter(d, avant);
    }
    // Resend takes a few requests a second: no burst.
    await new Promise((ok) => setTimeout(ok, 600));
  }
  return Response.json({
    essai,
    lettre,
    destinataires: lot.length,
    envoyes,
    restants: essai ? 0 : tous.length - envoyes - ecartes,
    erreurs,
  });
}
