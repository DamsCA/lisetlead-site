import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import {
  aujourdhui,
  avantLeDepart,
  BONUS_JOUR,
  BONUS_LIVRE,
  compter,
  GAGNANTS,
  joursPourGagner,
  LIVRES_MAX_PAR_JOUR,
  MINUTES_MAX_PAR_JOUR,
  SEUIL_JOUR,
  semaine,
  surInscription,
  TYPE_INSCRIPTION,
} from '@/libs/ouiread/defi';
import {
  exclus,
  joursAvantLaManche,
  joursParLecteur,
  json,
  lignesDeLaManche,
  mancheDemandee,
  seriesDesLecteurs,
} from '../serveur';
import { affiches, baseDuClassement, ordre, type Profil, type Score, TOP } from '../cache';

// GET [?manche=YYYY-MM] -> the leaderboard of the reading challenge: the first
// TOP readers (pseudo, photo, points) and, when the request carries the
// reader's token, their own rank and figures. Public: lisetlead.com/defi and
// the app show it: pseudo, photo, points, minutes, days read, streak, finished
// books (the rules say so), never names or e-mails.
// The leaderboard itself is computed at most every 45 seconds (../cache.ts);
// the reader's own figures are read fresh.
// A round one signs up for (defi.ts) also gives how many did and, before its first
// day, their pseudo and photo: the starting line.
export const dynamic = 'force-dynamic';

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const jour = aujourdhui();
  const manche = mancheDemandee(url.searchParams.get('manche'), jour);
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  const horsConcours = exclus();

  let base;
  try {
    base = await baseDuClassement(manche, affiches(horsConcours));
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

  const avant = avantLeDepart(manche, jour);
  const enCours = !avant && jour <= manche.fin;
  const inscrits = base.inscrits.filter((id) => !horsConcours.has(id));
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
    const autres = enCompetition.filter((x) => x.id !== user.id);
    const devant = s ? autres.filter((x) => ordre(x, s) < 0) : [];
    const classe = !hors && !!s && s.points > 0;
    // The days before the round: this month's first week, and the streak, which goes
    // on while a round has yet to begin.
    const jours = s?.jours ?? [];
    let toutes = jours;
    let maSerie = 0;
    let inscrit = inscrits.includes(user.id);
    if (enCours || avant) {
      const [serie, anciens, inscription] = await Promise.all([
        seriesDesLecteurs(manche, [{ id: user.id, jours }], jour).catch(() => null),
        semaine(jours, jour)[0]!.jour < manche.debut
          ? joursAvantLaManche(manche, [user.id]).catch(() => null)
          : null,
        surInscription(manche)
          ? lignesDeLaManche(manche, user.id, [TYPE_INSCRIPTION]).catch(() => null)
          : null,
      ]);
      maSerie = serie?.get(user.id) ?? 0;
      toutes = [...(anciens?.get(user.id) ?? []), ...jours];
      if (inscription) inscrit = inscription.length > 0;
    }
    moi = {
      ...vitrine(user.id),
      rang: classe ? devant.length + 1 : null,
      // How many points to pass the reader above; the first one's lead instead.
      pourPasser: classe && devant.length ? devant.at(-1)!.points - s!.points + 1 : null,
      avance: classe && !devant.length && autres.length ? s!.points - autres[0]!.points : null,
      horsConcours: hors,
      inscrit,
      points: s?.points ?? 0,
      minutes: s?.minutes ?? 0,
      joursLus: s?.joursLus ?? 0,
      livres: s?.livres ?? 0,
      minutesAujourdhui: toutes.find((j) => j.jour === jour)?.minutes ?? 0,
      serie: maSerie,
      semaine: enCours || avant ? semaine(toutes, jour) : [],
    };
  }

  return json({
    manche: { ...manche, avant, enCours, termine: jour > manche.fin },
    bareme: {
      joursPourGagner: joursPourGagner(manche),
      minutesMaxParJour: MINUTES_MAX_PAR_JOUR,
      seuilJour: SEUIL_JOUR,
      bonusJour: BONUS_JOUR,
      bonusLivre: BONUS_LIVRE,
      livresMaxParJour: LIVRES_MAX_PAR_JOUR,
      gagnants: GAGNANTS,
    },
    participants: enCompetition.length,
    // Everybody in it, signed up or already reading: this number only goes up.
    joueurs: new Set([...inscrits, ...enCompetition.map((s) => s.id)]).size,
    inscrits: surInscription(manche) ? inscrits.length : null,
    depart: avant
      ? inscrits.slice(0, TOP).map((id) => ({ ...vitrine(id), moi: id === user?.id || undefined }))
      : [],
    classement: top.map((x, i) => ({
      rang: i + 1,
      ...vitrine(x.id),
      points: x.points,
      minutes: x.minutes,
      joursLus: x.joursLus,
      livres: x.livres,
      serie: base.series?.[x.id] ?? 0,
      moi: x.id === user?.id || undefined,
    })),
    moi,
  });
}
