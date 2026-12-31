import { md5 } from 'js-md5';
import { joursPourGagner, type Manche, mancheDu } from '@/libs/ouiread/defi';
import {
  type Contexte,
  gagnants,
  leconDe,
  messageDe,
  performance,
  PRIX,
} from '@/libs/ouiread/bilanDefi';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { affiches, baseDuClassement } from '../cache';
import { exclus, json } from '../serveur';

// Shared by the routes of a round that is over (api/defi/bilan/*).

/**
 * The organizer's own accounts, by the fingerprint of their id: the repository is
 * public. They stay in the ranking, marked « hors concours », and receive no book
 * (the rules: « L'organisateur et ses proches ne concourent pas »).
 */
const ORGANISATEUR = new Set(['4ec47577f2857f9b7218788210489e3e']);
export const estOrganisateur = (id: string) => ORGANISATEUR.has(md5(id));

const veille = (jour: string) =>
  new Date(Date.parse(`${jour}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
const lendemain = (jour: string) =>
  new Date(Date.parse(`${jour}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** The round before the one of this day: the last one that is over. */
export const mancheFinie = (jour: string) => mancheDu(veille(mancheDu(jour).debut));
export const mancheSuivante = (manche: Manche) => mancheDu(lendemain(manche.fin));

/** The caller, when they are one of the owner's accounts (admins_stats); else the refusal. */
export const proprietaire = async (req: Request) => {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return { refus: json({ error: 'NOT_AUTHENTICATED' }, 401), user: null };
  const { data } = await createSupabaseAdminClient()
    .from('admins_stats')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!data) return { refus: json({ error: 'FORBIDDEN' }, 403), user };
  return { refus: null, user };
};

/** Everything a round says once it is over: its ranking, its winners, and each reader's words. */
export const bilanDe = async (manche: Manche) => {
  const horsClassement = exclus();
  const base = await baseDuClassement(manche, affiches(horsClassement));
  const classement = base.scores
    .filter((s) => !horsClassement.has(s.id))
    .map((s) => ({ id: s.id, ...performance(manche, s.jours) }));
  const recoivent = gagnants(manche, classement, estOrganisateur);
  const suivante = mancheSuivante(manche);
  const finisseurs = classement.filter((l) => l.livres > 0).length;

  const contexte = (rang: number): Contexte => {
    const l = classement[rang - 1]!;
    return {
      rang,
      gagnant: recoivent.includes(l),
      horsConcours: estOrganisateur(l.id),
      derriereHorsConcours: classement.slice(0, rang - 1).some((x) => estOrganisateur(x.id)),
      participants: classement.length,
      finisseurs,
      plusReguliers: classement.filter((x) => x.joursLus > l.joursLus).length,
      joursDemandes: joursPourGagner(manche),
    };
  };

  return {
    profils: base.profils,
    classement,
    gagnants: recoivent,
    suivante,
    prix: PRIX[manche.id] ?? null,
    minutes: classement.reduce((n, l) => n + l.minutes, 0),
    livres: classement.reduce((n, l) => n + l.livres, 0),
    message: (rang: number) => messageDe(classement[rang - 1]!, contexte(rang)),
    lecon: leconDe({
      manche,
      suivante,
      meilleur: classement[0]?.points ?? 0,
      tousLesJours: classement.some((l) => l.joursLus === l.calendrier.length),
    }),
  };
};
