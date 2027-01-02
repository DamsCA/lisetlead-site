import { md5 } from 'js-md5';
import {
  joursPourGagner,
  type Manche,
  mancheApres,
  mancheDu,
  moisOffert,
} from '@/libs/ouiread/defi';
import {
  type Contexte,
  gagnants,
  leconDe,
  messageDe,
  performance,
  PRIX,
} from '@/libs/ouiread/bilanDefi';
import { dernierJourDuMois, numerosDe, PRODUIT_GAGNE } from '@/libs/ouiread/moisGagne';
import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { affiches, baseDuClassement } from '../cache';
import { exclus, json } from '../serveur';

// Shared by the routes of a round that is over (api/defi/bilan/*).

/** Accounts that take no prize, by the fingerprint of their id. */
const SANS_LOT = new Set(['4ec47577f2857f9b7218788210489e3e']);
export const sansLot = (id: string) => SANS_LOT.has(md5(id));

const veille = (jour: string) =>
  new Date(Date.parse(`${jour}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** The round before the one of this day: the last one that is over. */
export const mancheFinie = (jour: string) => mancheDu(veille(mancheDu(jour).ouverture));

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

/** The months of Plus given for a round: each reader's, with its last day. */
export const moisDonnes = async (manche: string) => {
  const { data, error } = await createSupabaseAdminClient()
    .from('store_subscriptions')
    .select('user_id, expires_at')
    .eq('product_id', PRODUIT_GAGNE)
    .like('original_id', numerosDe(manche));
  if (error) throw new Error(error.message);
  return new Map(
    ((data ?? []) as Array<{ user_id: string; expires_at: string }>).map((l) => [
      l.user_id,
      dernierJourDuMois(l.expires_at),
    ]),
  );
};

/** Everything a round says once it is over: its ranking, its winners, and each reader's words. */
export const bilanDe = async (manche: Manche) => {
  const horsClassement = exclus();
  const base = await baseDuClassement(manche, affiches(horsClassement));
  const classement = base.scores
    .filter((s) => !horsClassement.has(s.id))
    .map((s) => ({ id: s.id, ...performance(manche, s.jours) }));
  const recoivent = gagnants(manche, classement, sansLot);
  const assez = (l: { joursLus: number }) => l.joursLus >= joursPourGagner(manche);
  const mois = moisOffert(manche) ? classement.filter((l) => assez(l) && !sansLot(l.id)) : [];
  const suivante = mancheApres(manche);
  const finisseurs = classement.filter((l) => l.livres > 0).length;

  const contexte = (rang: number): Contexte => {
    const l = classement[rang - 1]!;
    return {
      rang,
      gagnant: recoivent.includes(l),
      mois: mois.includes(l),
      sansLot: sansLot(l.id),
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
    /** Who wins a month of Plus: everybody who read enough days. */
    mois,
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
