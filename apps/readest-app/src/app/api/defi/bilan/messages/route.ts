import { aujourdhui, jourDesMois } from '@/libs/ouiread/defi';
import { BILANS_VALIDES } from '@/libs/ouiread/bilanDefi';
import { adresseProuvee, lienDesinscription, secretLettre } from '@/libs/ouiread/lettre';
import { lettreBilan } from '@/libs/ouiread/lettreBilan';
import { unMoisApres } from '@/libs/ouiread/moisGagne';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { json, mancheDemandee } from '../../serveur';
import { bilanDe, moisDonnes, proprietaire, sansLot } from '../serveur';

// POST { manche, essai, comme } -> the e-mail of a round that is over, to each reader
// who took part, in the words of their own story (owner's ask, 31 Dec 2026:
// « envoie-leur un message pour les féliciter de leur participation… cohérent à leur
// performance »). Owner's accounts only, and each sending is his yes on the texts.
// Who gets it: the winners (the rules say they are told by e-mail), once their book is
// in their library and their month of Plus open; the others only if they said yes to our news, with a proven address.
// « essai » (the default) sends the caller the e-mail of the reader ranked « comme ».
// By batches, like the Sunday letter (api/nouvelles/envoyer): « restants » says how many
// are left; call again until 0. Each reader keeps the round's id in
// app_metadata.bilan_defi, written before the e-mail goes: never twice.
export const dynamic = 'force-dynamic';

const EXPEDITEUR = 'Lis et Lead <nouvelles@lisetlead.com>';
const REPONSES = 'contact@lisetlead.com';
const SITE = 'https://lisetlead.com';
const PAR_APPEL = 20;

type Meta = Parameters<typeof adresseProuvee>[0] & {
  nouvelles_email?: { oui?: boolean; confirme?: unknown };
  bilan_defi?: string;
};

export async function POST(req: Request): Promise<Response> {
  const { refus, user } = await proprietaire(req);
  if (refus || !user) return refus ?? json({ error: 'NOT_AUTHENTICATED' }, 401);
  const cle = process.env['RESEND_API_KEY'];
  const secret = secretLettre();
  if (!cle || !secret) return json({ error: 'envoi non réglé sur le serveur' }, 503);

  const body = (await req.json().catch(() => null)) as {
    manche?: unknown;
    essai?: unknown;
    comme?: unknown;
  } | null;
  const jour = aujourdhui();
  const manche = mancheDemandee(typeof body?.manche === 'string' ? body.manche : null, jour);
  const essai = body?.essai !== false;
  if (!essai && (jour <= manche.fin || !BILANS_VALIDES.has(manche.id))) {
    return json({ error: 'Ce défi n’est pas terminé, ou son bilan n’est pas validé.' }, 409);
  }

  const admin = createSupabaseAdminClient();
  const b = await bilanDe(manche);
  const exemplaires = b.prix?.exemplaires ?? [];
  const gagne = (id: string) => b.gagnants.findIndex((g) => g.id === id);
  const aUnMois = new Set(b.mois.map((l) => l.id));
  const gagnant = (id: string) => gagne(id) >= 0 || aUnMois.has(id);
  const mois = aUnMois.size ? await moisDonnes(manche.id) : new Map<string, string>();

  const { data: profils } = await admin
    .from('profiles')
    .select('user_id, pseudo')
    .in(
      'user_id',
      b.classement.map((l) => l.id),
    );
  const pseudos = new Map(
    ((profils ?? []) as { user_id: string; pseudo: string | null }[]).map((p) => [
      p.user_id,
      p.pseudo,
    ]),
  );

  const envoyer = async (a: string, lecteur: string, rang: number) => {
    const lienStop = gagnant(lecteur) ? null : await lienDesinscription(SITE, lecteur, secret);
    // His trial before the end shows the month as it will be.
    const fin =
      mois.get(lecteur) ??
      (essai && aUnMois.has(lecteur) ? unMoisApres(jourDesMois(manche)) : undefined);
    const { objet, html } = lettreBilan({
      manche,
      pseudo: pseudos.get(lecteur) ?? null,
      message: b.message(rang),
      lecon: b.lecon,
      prix: gagne(lecteur) >= 0 ? b.prix : null,
      mois: fin ? { fin } : null,
      lien: `${SITE}/defi?bilan=${manche.id}`,
      desinscription: lienStop,
    });
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: EXPEDITEUR,
        to: [a],
        reply_to: REPONSES,
        subject: objet,
        html,
        ...(lienStop
          ? {
              headers: {
                // One-tap « unsubscribe » in mail apps (RFC 8058): POST to this address.
                'List-Unsubscribe': `<${lienStop.replace('/nouvelles/desinscription?', '/api/nouvelles/desinscrire?')}>`,
                'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
              },
            }
          : {}),
      }),
    }).catch(() => null);
    return r?.ok ? null : `${r ? r.status : 'réseau'}`;
  };

  if (essai) {
    const rang = Math.min(Math.max(Number(body?.comme) || 1, 1), b.classement.length);
    const l = b.classement[rang - 1];
    if (!l || !user.email) return json({ error: 'personne à ce rang' }, 400);
    const erreur = await envoyer(user.email, l.id, rang);
    return json({ essai, rang, envoyes: erreur ? 0 : 1, erreurs: erreur ? [erreur] : [] });
  }

  // Every account once, by its id: the readers of the round and what they agreed to.
  const comptes = new Map<string, { email: string; confirme: boolean; meta: Meta }>();
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) return json({ error: 'La liste des lecteurs ne répond pas. Réessayez.' }, 503);
    for (const u of data.users) {
      if (!u.email) continue;
      comptes.set(u.id, {
        email: u.email,
        confirme: !!u.email_confirmed_at,
        meta: (u.app_metadata ?? {}) as Meta,
      });
    }
    if (data.users.length < 1000) break;
  }
  const peut = (id: string) => {
    const c = comptes.get(id);
    if (!c || c.meta.bilan_defi === manche.id || sansLot(id)) return false;
    return (
      gagnant(id) || (c.confirme && c.meta.nouvelles_email?.oui === true && adresseProuvee(c.meta))
    );
  };
  const tous = b.classement.map((l, i) => ({ id: l.id, rang: i + 1 })).filter((l) => peut(l.id));

  let envoyes = 0;
  let ecartes = 0;
  const erreurs: string[] = [];
  for (const { id, rang } of tous.slice(0, PAR_APPEL)) {
    const place = gagne(id);
    if (place >= 0) {
      // « Il est déjà dans votre bibliothèque » : never said before it is true.
      const hash = exemplaires[place]?.hash;
      const { data: recu } = hash
        ? await admin
            .from('books')
            .select('book_hash')
            .eq('user_id', id)
            .eq('book_hash', hash)
            .limit(1)
        : { data: null };
      if (!recu?.length) {
        erreurs.push(`${rang}e : livre pas encore remis`);
        continue;
      }
    }
    if (aUnMois.has(id) && !mois.has(id)) {
      erreurs.push(`${rang}e : mois pas encore ouvert`);
      continue;
    }
    // The account read again just before: a reader who said no a moment ago gets
    // nothing, and the note never writes back an older consent.
    const { data: frais } = await admin.auth.admin.getUserById(id);
    const meta = (frais?.user?.app_metadata ?? null) as Meta | null;
    if (
      !meta ||
      meta.bilan_defi === manche.id ||
      (!gagnant(id) && (meta.nouvelles_email?.oui !== true || !adresseProuvee(meta)))
    ) {
      ecartes++;
      continue;
    }
    const noter = (valeur: string | null) =>
      admin.auth.admin.updateUserById(id, { app_metadata: { ...meta, bilan_defi: valeur } });
    const { error } = await noter(manche.id);
    if (error) {
      erreurs.push(`${rang}e : note`);
      continue;
    }
    const erreur = await envoyer(comptes.get(id)!.email, id, rang);
    if (erreur) {
      erreurs.push(`${rang}e : ${erreur}`);
      await noter(null);
    } else envoyes++;
    // Resend takes a few requests a second: no burst.
    await new Promise((ok) => setTimeout(ok, 600));
  }
  return json({
    essai,
    manche: manche.id,
    destinataires: tous.length,
    envoyes,
    restants: tous.length - envoyes - ecartes,
    erreurs,
  });
}
