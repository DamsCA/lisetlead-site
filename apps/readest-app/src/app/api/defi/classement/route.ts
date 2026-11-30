import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import {
  aujourdhui,
  BONUS_JOUR,
  BONUS_LIVRE,
  compter,
  GAGNANTS,
  LIVRES_MAX_PAR_JOUR,
  MINUTES_MAX_PAR_JOUR,
  SEUIL_JOUR,
  serie,
} from '@/libs/ouiread/defi';
import { exclus, joursParLecteur, json, lignesDeLaManche, mancheDemandee } from '../serveur';
import { baseDuClassement, ordre, type Profil, type Score } from '../cache';

// GET [?manche=YYYY-MM] -> the leaderboard of the reading challenge: the first
// TOP readers (pseudo, photo, points) and, when the request carries the
// reader's token, their own rank and figures. Public: lisetlead.com/defi and
// the app show it. Only pseudos and photos are shown, never names or e-mails.
// The leaderboard itself is computed at most every 45 seconds (../cache.ts);
// the reader's own figures are read fresh.
export const dynamic = 'force-dynamic';

const TOP = 20;

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const jour = aujourdhui();
  const manche = mancheDemandee(url.searchParams.get('manche'), jour);
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  const horsConcours = exclus();

  let base;
  try {
    base = await baseDuClassement(manche, (scores) =>
      scores
        .filter((s) => !horsConcours.has(s.id))
        .slice(0, TOP)
        .map((s) => s.id),
    );
  } catch (e) {
    console.error('defi/classement:', (e as Error).message);
    return json({ error: 'Le classement ne répond pas. Réessayez dans un instant.' }, 503);
  }
  const enCompetition = base.scores.filter((s) => !horsConcours.has(s.id));
  const top = enCompetition.slice(0, TOP);

  const profils = new Map<string, Profil>(Object.entries(base.profils));
  if (user && !profils.has(user.id)) {
    const { data } = await createSupabaseAdminClient()
      .from('profiles')
      .select('pseudo, avatar_version')
      .eq('user_id', user.id)
      .maybeSingle();
    if (data) profils.set(user.id, data as Profil);
  }
  const vitrine = (id: string) => {
    const p = profils.get(id);
    return {
      pseudo: p?.pseudo || null,
      avatar: p?.avatar_version ? `/api/profile/avatar/${id}?v=${p.avatar_version}` : null,
    };
  };

  const enCours = jour >= manche.debut && jour <= manche.fin;
  let moi = null;
  if (user) {
    // The reader's own rows, read now: their points and minutes are never stale.
    let s: Score | undefined;
    try {
      const jours = joursParLecteur(await lignesDeLaManche(manche, user.id)).get(user.id) ?? [];
      s = { id: user.id, jours, ...compter(jours) };
    } catch {
      s = base.scores.find((x) => x.id === user.id);
    }
    const hors = horsConcours.has(user.id);
    const rang =
      !hors && s && s.points > 0
        ? enCompetition.filter((x) => x.id !== user.id && ordre(x, s) < 0).length + 1
        : null;
    moi = {
      ...vitrine(user.id),
      rang,
      horsConcours: hors,
      points: s?.points ?? 0,
      minutes: s?.minutes ?? 0,
      joursLus: s?.joursLus ?? 0,
      livres: s?.livres ?? 0,
      minutesAujourdhui: s?.jours.find((j) => j.jour === jour)?.minutes ?? 0,
      serie: s && enCours ? serie(s.jours, jour) : 0,
    };
  }

  return json({
    manche: { ...manche, enCours, termine: jour > manche.fin },
    bareme: {
      minutesMaxParJour: MINUTES_MAX_PAR_JOUR,
      seuilJour: SEUIL_JOUR,
      bonusJour: BONUS_JOUR,
      bonusLivre: BONUS_LIVRE,
      livresMaxParJour: LIVRES_MAX_PAR_JOUR,
      gagnants: GAGNANTS,
    },
    participants: enCompetition.length,
    classement: top.map((x, i) => ({
      rang: i + 1,
      ...vitrine(x.id),
      points: x.points,
      joursLus: x.joursLus,
      livres: x.livres,
      moi: x.id === user?.id || undefined,
    })),
    moi,
  });
}
