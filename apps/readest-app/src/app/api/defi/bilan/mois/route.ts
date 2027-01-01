import { aujourdhui, jourDesMois, moisOffert } from '@/libs/ouiread/defi';
import {
  dernierJourDuMois,
  ligneDuMois,
  PRODUIT_GAGNE,
  unMoisApres,
} from '@/libs/ouiread/moisGagne';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { json, mancheDemandee } from '../../serveur';
import { bilanDe, moisDonnes, proprietaire } from '../serveur';

// The month of Lis et Lead Plus won at the reading challenge (libs/ouiread/moisGagne.ts).
export const dynamic = 'force-dynamic';

// GET -> { fin }: the last day of the month this reader won, while it is all the Plus
// they have; null for a subscriber, who has a subscription to manage.
export async function GET(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: 'NOT_AUTHENTICATED' }, 401);
  const admin = createSupabaseAdminClient();
  const [compte, lignes] = await Promise.all([
    admin.from('plans').select('plan').eq('id', user.id).maybeSingle(),
    admin
      .from('store_subscriptions')
      .select('product_id, expires_at')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString()),
  ]);
  if (compte.error || lignes.error) return json({ error: 'read failed' }, 503);
  const enCours = (lignes.data ?? []) as Array<{ product_id: string; expires_at: string }>;
  const paie =
    (compte.data?.plan ?? 'free') !== 'free' || enCours.some((l) => l.product_id !== PRODUIT_GAGNE);
  const fin = enCours.map((l) => l.expires_at).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
  return json({ fin: fin && !paie ? dernierJourDuMois(fin) : null });
}

/** The readers who have Plus by their own means: a month more would change nothing for
 * them, and it is the owner's to settle. */
const abonnes = async () => {
  const admin = createSupabaseAdminClient();
  const [comptes, boutiques] = await Promise.all([
    admin.from('plans').select('id').neq('plan', 'free'),
    admin
      .from('store_subscriptions')
      .select('user_id')
      .eq('status', 'active')
      .gt('expires_at', new Date().toISOString())
      .neq('product_id', PRODUIT_GAGNE),
  ]);
  const erreur = comptes.error ?? boutiques.error;
  if (erreur) throw new Error(erreur.message);
  return new Set([
    ...((comptes.data ?? []) as Array<{ id: string }>).map((l) => l.id),
    ...((boutiques.data ?? []) as Array<{ user_id: string }>).map((l) => l.user_id),
  ]);
};

// POST { manche, essai } -> gives the month to every reader of a round that is over who
// has read enough days. Owner's accounts only. « essai » (the default) only says who
// would receive it, before the end too. A second call gives it to nobody twice.
export async function POST(req: Request): Promise<Response> {
  const { refus } = await proprietaire(req);
  if (refus) return refus;
  const body = (await req.json().catch(() => null)) as { manche?: unknown; essai?: unknown } | null;
  const jour = aujourdhui();
  const manche = mancheDemandee(typeof body?.manche === 'string' ? body.manche : null, jour);
  const essai = body?.essai !== false;
  if (!moisOffert(manche)) return json({ error: 'Ce défi n’offre pas de mois de Plus.' }, 409);
  if (!essai && jour <= manche.fin) return json({ error: 'Ce défi n’est pas terminé.' }, 409);
  const depart = jour > manche.fin ? jour : jourDesMois(manche);

  try {
    const [b, avant, payants] = await Promise.all([
      bilanDe(manche),
      moisDonnes(manche.id),
      abonnes(),
    ]);
    const aDonner = b.mois.filter((l) => !avant.has(l.id) && !payants.has(l.id));
    if (!essai && aDonner.length) {
      const { error } = await createSupabaseAdminClient()
        .from('store_subscriptions')
        .upsert(
          aDonner.map((l) => ligneDuMois(l.id, manche.id, depart)),
          { onConflict: 'platform,original_id', ignoreDuplicates: true },
        );
      if (error) throw new Error(error.message);
    }
    // What the table holds, not what was asked of it.
    const apres = essai ? avant : await moisDonnes(manche.id);
    return json({
      essai,
      manche: manche.id,
      fin: unMoisApres(depart),
      gagnants: b.mois.length,
      resultats: b.mois.map((l) => ({
        rang: b.classement.indexOf(l) + 1,
        pseudo: b.profils[l.id]?.pseudo ?? null,
        jours: l.joursLus,
        fin: apres.get(l.id) ?? null,
        etat: avant.has(l.id)
          ? 'déjà donné'
          : payants.has(l.id)
            ? 'a déjà Plus : à régler à la main'
            : essai
              ? 'à donner'
              : apres.has(l.id)
                ? 'donné'
                : 'échec',
      })),
    });
  } catch (e) {
    console.error('defi/bilan/mois:', (e as Error).message);
    return json({ error: 'La base ne répond pas. Réessayez : rien n’est donné deux fois.' }, 503);
  }
}
