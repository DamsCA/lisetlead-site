import { habillerLettre, lienDesinscription, secretLettre } from '@/libs/ouiread/lettre';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';

// Sends the Sunday letter (owner's plan, 30 Nov 2026) through Resend, to the
// readers who ticked « nouvelles par e-mail » and to them only. Owner's accounts
// only (admins_stats), and each sending is the owner's yes on the exact text
// (his rule: nothing goes out without it). « essai » sends it to the caller
// alone, to see it in a real mailbox first.
// POST { objet, corps (HTML, « {pseudo} » allowed), essai }

export const dynamic = 'force-dynamic';

const EXPEDITEUR = 'Lis et Lead <nouvelles@lisetlead.com>';
const REPONSES = 'contact@lisetlead.com';
const SITE = 'https://lisetlead.com';

type Destinataire = { id: string; email: string };

const abonnes = async (admin: ReturnType<typeof createSupabaseAdminClient>) => {
  const liste: Destinataire[] = [];
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error(error.message);
    for (const u of data.users) {
      const accord = (u.app_metadata as { nouvelles_email?: { oui?: boolean } } | undefined)
        ?.nouvelles_email;
      if (accord?.oui === true && u.email) liste.push({ id: u.id, email: u.email });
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
  } | null;
  const objet = typeof body?.objet === 'string' ? body.objet.trim() : '';
  const corps = typeof body?.corps === 'string' ? body.corps : '';
  if (!objet || !corps) return Response.json({ error: 'objet et corps requis' }, { status: 400 });

  const destinataires: Destinataire[] =
    body?.essai === false ? await abonnes(admin) : [{ id: user.id, email: user.email ?? '' }];
  const { data: profils } = await admin
    .from('profiles')
    .select('user_id, pseudo')
    .in(
      'user_id',
      destinataires.map((d) => d.id),
    );
  const pseudos = new Map(
    ((profils ?? []) as { user_id: string; pseudo: string | null }[]).map((p) => [
      p.user_id,
      p.pseudo,
    ]),
  );

  let envoyes = 0;
  const erreurs: string[] = [];
  for (const d of destinataires) {
    if (!d.email) continue;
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
    else erreurs.push(`${d.id.slice(0, 8)}: ${r ? r.status : 'réseau'}`);
    // Resend takes a few requests a second: no burst.
    await new Promise((ok) => setTimeout(ok, 600));
  }
  return Response.json({
    essai: body?.essai !== false,
    destinataires: destinataires.length,
    envoyes,
    erreurs,
  });
}
