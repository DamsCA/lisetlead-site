import { createSupabaseAdminClient } from '@/utils/supabase';
import { validateUserAndToken } from '@/utils/access';
import { aujourdhui, debutDeManche, jourDesMois } from '@/libs/ouiread/defi';
import { BILANS_VALIDES, pointsSansSauterUnJour } from '@/libs/ouiread/bilanDefi';
import { unMoisApres } from '@/libs/ouiread/moisGagne';
import type { Profil } from '../cache';
import { TOP } from '../cache';
import { json, mancheDemandee } from '../serveur';
import { bilanDe, mancheFinie, moisDonnes, proprietaire } from './serveur';

// GET [?manche=YYYY-MM] -> the story of a round that is over (app/defi/BilanStory.tsx):
// how many readers took part, the first three, who receives a book, and, with the
// reader's token, their own month and the words that go with it. By default, the
// last round that is over. { ouvert: false } until its last day has passed (UTC,
// like the rules) and until the owner has approved it (BILANS_VALIDES).
// Public: only what the rules say is shown (pseudo, photo, points, minutes, days
// read, days in a row, books finished). The reader's own days go to them alone.
// ?apercu=1 shows it before the end, to the owner's accounts only; &comme=N gives
// him what the Nth reader will see.
export const dynamic = 'force-dynamic';

/** Whether this reader has the prize in their library. */
const dejaRecu = async (userId: string, hash: string) => {
  const { data } = await createSupabaseAdminClient()
    .from('books')
    .select('book_hash')
    .eq('user_id', userId)
    .eq('book_hash', hash)
    .is('deleted_at', null)
    .limit(1);
  return !!data?.length;
};

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const jour = aujourdhui();
  const demandee = url.searchParams.get('manche');
  const manche = demandee ? mancheDemandee(demandee, jour) : mancheFinie(jour);
  const apercu = url.searchParams.get('apercu') === '1' && !(await proprietaire(req)).refus;
  if (!apercu && (jour <= manche.fin || !BILANS_VALIDES.has(manche.id))) {
    return json({ ouvert: false });
  }

  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  let b;
  try {
    b = await bilanDe(manche);
  } catch (e) {
    console.error('defi/bilan:', (e as Error).message);
    return json({ error: 'Les résultats ne répondent pas. Réessayez dans un instant.' }, 503);
  }

  const comme = apercu ? Number(url.searchParams.get('comme')) : 0;
  const rang = comme > 0 ? comme : b.classement.findIndex((l) => l.id === user?.id) + 1;
  const moi = b.classement[rang - 1];

  const profils = new Map<string, Profil>(Object.entries(b.profils));
  const inconnus = [...b.gagnants.map((g) => g.id), ...(moi ? [moi.id] : [])].filter(
    (id) => !profils.has(id),
  );
  if (inconnus.length) {
    const { data } = await createSupabaseAdminClient()
      .from('profiles')
      .select('user_id, pseudo, avatar_version')
      .in('user_id', inconnus);
    for (const p of (data ?? []) as Array<Profil & { user_id: string }>) profils.set(p.user_id, p);
  }
  const vitrine = (id: string) => {
    const p = profils.get(id);
    return {
      pseudo: p?.pseudo || null,
      avatar: p?.avatar_version ? `/api/profile/avatar/${id}?v=${p.avatar_version}` : null,
    };
  };
  const chiffres = (l: (typeof b.classement)[number]) => ({
    points: l.points,
    minutes: l.minutes,
    joursLus: l.joursLus,
    serie: l.serie,
    livres: l.livres,
  });

  const place = moi ? b.gagnants.indexOf(moi) : -1;
  const exemplaire = place >= 0 ? b.prix?.exemplaires[place] : undefined;
  // The month of Plus: told once it is open (api/defi/bilan/mois), or in his preview.
  const finDuMois =
    moi && b.mois.includes(moi)
      ? ((await moisDonnes(manche.id).catch(() => null))?.get(moi.id) ??
        (apercu ? unMoisApres(jourDesMois(manche)) : null))
      : null;

  return json({
    ouvert: true,
    /** Still at the top of the library, and opens there by itself once. */
    enTete: debutDeManche(jour) && mancheFinie(jour).id === manche.id,
    manche: { id: manche.id, titre: manche.titre, debut: manche.debut, fin: manche.fin },
    participants: b.classement.length,
    minutes: b.minutes,
    livres: b.livres,
    podium: b.classement.slice(0, 3).map((l, i) => ({
      rang: i + 1,
      ...vitrine(l.id),
      ...chiffres(l),
    })),
    gagnants: b.gagnants.map((l) => ({ rang: b.classement.indexOf(l) + 1, ...vitrine(l.id) })),
    lecon: b.lecon,
    regularite: { points: pointsSansSauterUnJour(manche), premier: b.classement[0]?.points ?? 0 },
    moi: moi
      ? {
          ...vitrine(moi.id),
          ...chiffres(moi),
          // Further down, the place would only hurt: their minutes say enough.
          rang: rang <= TOP ? rang : null,
          calendrier: moi.calendrier,
          message: b.message(rang),
          mois: finDuMois ? { fin: finDuMois } : null,
          prix:
            place >= 0
              ? {
                  titre: b.prix?.titre ?? null,
                  auteur: b.prix?.auteur ?? null,
                  livre:
                    exemplaire && (await dejaRecu(moi.id, exemplaire.hash))
                      ? exemplaire.hash
                      : null,
                }
              : null,
        }
      : null,
  });
}
