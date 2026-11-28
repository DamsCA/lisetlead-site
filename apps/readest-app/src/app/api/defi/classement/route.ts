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

// GET [?manche=YYYY-MM] -> the leaderboard of the reading challenge: the first
// TOP readers (pseudo, photo, points) and, when the request carries the
// reader's token, their own rank and figures. Public: lisetlead.com/defi and
// the app show it. Only pseudos and photos are shown, never names or e-mails.
export const dynamic = 'force-dynamic';

const TOP = 20;

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const jour = aujourdhui();
  const manche = mancheDemandee(url.searchParams.get('manche'), jour);
  const { user } = await validateUserAndToken(req.headers.get('authorization'));

  let lignes;
  try {
    lignes = await lignesDeLaManche(manche);
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
  const horsConcours = exclus();
  const scores = [...joursParLecteur(lignes)]
    .map(([id, jours]) => ({ id, jours, ...compter(jours) }))
    .filter((s) => s.points > 0 && (!horsConcours.has(s.id) || s.id === user?.id))
    .sort((a, b) => b.points - a.points || b.joursLus - a.joursLus);
  const enCompetition = scores.filter((s) => !horsConcours.has(s.id));

  const top = enCompetition.slice(0, TOP);
  const ids = [...new Set([...top.map((s) => s.id), ...(user ? [user.id] : [])])];
  const profils = new Map<string, { pseudo: string | null; avatar_version: number | null }>();
  if (ids.length) {
    const { data } = await createSupabaseAdminClient()
      .from('profiles')
      .select('user_id, pseudo, avatar_version')
      .in('user_id', ids);
    for (const p of data ?? []) profils.set(p.user_id, p);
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
    const s = scores.find((x) => x.id === user.id);
    const rang = enCompetition.findIndex((x) => x.id === user.id);
    moi = {
      ...vitrine(user.id),
      rang: rang >= 0 ? rang + 1 : null,
      horsConcours: horsConcours.has(user.id),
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
    classement: top.map((s, i) => ({
      rang: i + 1,
      ...vitrine(s.id),
      points: s.points,
      joursLus: s.joursLus,
      livres: s.livres,
      moi: s.id === user?.id || undefined,
    })),
    moi,
  });
}
