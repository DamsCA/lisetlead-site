import { aujourdhui } from '@/libs/ouiread/defi';
import { BILANS_VALIDES } from '@/libs/ouiread/bilanDefi';
import { copyGift } from '@/libs/ouiread/welcomeGift';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { json, mancheDemandee } from '../../serveur';
import { bilanDe, proprietaire } from '../serveur';

// POST { manche, essai } -> puts the prizes of a round that is over in the winners'
// libraries: the copies the owner has bought, one per winner (PRIX, bilanDefi.ts).
// Owner's accounts only, and each time on his yes. « essai » (the default) only
// says who would receive what. A winner who already has the book is skipped, so a
// second call never gives it twice.
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const { refus } = await proprietaire(req);
  if (refus) return refus;
  const body = (await req.json().catch(() => null)) as { manche?: unknown; essai?: unknown } | null;
  const jour = aujourdhui();
  const manche = mancheDemandee(typeof body?.manche === 'string' ? body.manche : null, jour);
  const essai = body?.essai !== false;
  if (!essai && (jour <= manche.fin || !BILANS_VALIDES.has(manche.id))) {
    return json({ error: 'Ce défi n’est pas terminé, ou son bilan n’est pas validé.' }, 409);
  }

  const b = await bilanDe(manche);
  const exemplaires = b.prix?.exemplaires ?? [];
  if (!essai && exemplaires.length < b.gagnants.length) {
    return json({ error: 'Il manque des exemplaires : un par gagnant.' }, 409);
  }
  const bucket = process.env['R2_BUCKET_NAME'];
  if (!essai && !bucket) return json({ error: 'R2_BUCKET_NAME manquant' }, 503);

  const admin = createSupabaseAdminClient();
  const resultats = [];
  for (const [i, g] of b.gagnants.entries()) {
    const exemplaire = exemplaires[i];
    const ligne = {
      rang: b.classement.indexOf(g) + 1,
      pseudo: b.profils[g.id]?.pseudo ?? null,
      fichier: exemplaire?.fichier ?? null,
    };
    if (!exemplaire) {
      resultats.push({ ...ligne, etat: 'exemplaire à acheter' });
      continue;
    }
    const { data: deja } = await admin
      .from('books')
      .select('book_hash')
      .eq('user_id', g.id)
      .eq('book_hash', exemplaire.hash)
      .limit(1);
    if (deja?.length) {
      resultats.push({ ...ligne, etat: 'déjà remis' });
      continue;
    }
    if (essai) {
      resultats.push({ ...ligne, etat: 'à remettre' });
      continue;
    }
    try {
      const hash = await copyGift(
        g.id,
        bucket!,
        `cadeaux/${exemplaire.fichier}`,
        new Date().toISOString(),
      );
      resultats.push({ ...ligne, etat: hash === exemplaire.hash ? 'remis' : 'autre empreinte' });
    } catch (e) {
      console.error('defi/bilan/livres:', (e as Error).message);
      resultats.push({ ...ligne, etat: 'échec' });
    }
  }
  return json({ essai, manche: manche.id, prix: b.prix?.titre ?? null, resultats });
}
