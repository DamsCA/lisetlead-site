import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import {
  aujourdhui,
  avantLeDepart,
  LIVRES_MAX_PAR_JOUR,
  mancheDu,
  TYPE_LIVRES,
  TYPE_MINUTES,
} from '@/libs/ouiread/defi';
import { HASH, json, lignesDeLaManche, livreDuLecteur } from '../serveur';

// POST { livre } -> the reader reached the end of this book: BONUS_LIVRE points
// (libs/ouiread/defi.ts). A book counts once per round, LIVRES_MAX_PAR_JOUR a
// day, only after MINUTES_SUR_LE_LIVRE minutes really read on it in the round
// (so jumping to the last page of fifty books earns nothing), and only when it
// is a book the reader has: in their library, or a Lis et Lead book they may
// open (serveur.ts livreDuLecteur; an invented fingerprint gets « inconnu »).
export const dynamic = 'force-dynamic';

const MINUTES_SUR_LE_LIVRE = 5;

type MetaLivres = { livres?: string[] };

export async function POST(req: Request): Promise<Response> {
  const { user, token } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user || !token) return json({ error: 'NOT_AUTHENTICATED' }, 401);

  const body = (await req.json().catch(() => null)) as { livre?: unknown } | null;
  const livre = typeof body?.livre === 'string' && HASH.test(body.livre) ? body.livre : '';
  if (!livre) return json({ error: 'UNKNOWN_BOOK' }, 400);

  const jour = aujourdhui();
  const manche = mancheDu(jour);
  // Everyone starts from zero on the first day: until then a finished book earns nothing.
  if (avantLeDepart(manche, jour)) return json({ compte: false, raison: 'avant' });
  let lignes;
  try {
    lignes = await lignesDeLaManche(manche, user.id);
  } catch {
    return json({ compte: false, raison: 'reessayer' }, 409);
  }

  const dejaFinis = lignes
    .filter((l) => l.usage_type === TYPE_LIVRES)
    .flatMap((l) => ((l.metadata ?? {}) as MetaLivres).livres ?? []);
  if (dejaFinis.includes(livre)) return json({ compte: false, raison: 'deja' });

  const minutesSurLeLivre = lignes
    .filter((l) => l.usage_type === TYPE_MINUTES)
    .reduce(
      (n, l) =>
        n +
        Number(
          (l.metadata as { parLivre?: Record<string, number> } | null)?.parLivre?.[livre] ?? 0,
        ),
      0,
    );
  if (minutesSurLeLivre < MINUTES_SUR_LE_LIVRE)
    return json({ compte: false, raison: 'trop_court' });

  const ligne = lignes.find((l) => l.usage_type === TYPE_LIVRES && l.usage_date === jour);
  const avant = Number(ligne?.count ?? 0);
  if (avant >= LIVRES_MAX_PAR_JOUR) return json({ compte: false, raison: 'plafond' });

  let connu: boolean;
  try {
    connu = await livreDuLecteur(user.id, token, livre);
  } catch {
    return json({ compte: false, raison: 'reessayer' }, 409);
  }
  if (!connu) return json({ compte: false, raison: 'inconnu' });
  const livres = [...(((ligne?.metadata ?? {}) as MetaLivres).livres ?? []), livre];

  const supabase = createSupabaseAdminClient();
  if (!ligne) {
    const { error } = await supabase.from('usage_stats').insert({
      user_id: user.id,
      usage_type: TYPE_LIVRES,
      usage_date: jour,
      count: 1,
      metadata: { livres },
    });
    if (error) return json({ compte: false, raison: 'reessayer' }, 409);
    return json({ compte: true });
  }
  const { data: maj, error } = await supabase
    .from('usage_stats')
    .update({ count: avant + 1, metadata: { livres }, updated_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .eq('usage_type', TYPE_LIVRES)
    .eq('usage_date', jour)
    .eq('count', avant)
    .select('count');
  if (error) return json({ compte: false, raison: 'reessayer' }, 409);
  if (!maj?.length) return json({ compte: false, raison: 'reessayer' }, 409);
  return json({ compte: true });
}
