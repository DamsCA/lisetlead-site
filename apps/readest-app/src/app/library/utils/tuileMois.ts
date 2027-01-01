import { MOIS, NB_SEANCES, SEANCE_OFFERTE } from '@/libs/ouiread/mois/mois';
import { commence, nbFaits, prochaine } from '@/libs/ouiread/mois/progression';
import { lireMois } from '@/utils/moisAppli';

// The guided month among the books being read, in the store apps alone: loaded by
// hooks/useTuileMois.ts, never on the site.

export type TuileMois = {
  couverture: string;
  titre: string;
  ligne: string;
  /** From 0 to 1; null before the first session. */
  part: number | null;
};

/** Null once the thirty sessions are done. */
export const lireTuileMois = (): TuileMois | null => {
  const etat = lireMois();
  if (etat && nbFaits(etat) >= NB_SEANCES) return null;
  const parti = !!etat && commence(etat);
  const jour = (etat && prochaine(etat)) ?? SEANCE_OFFERTE;
  return {
    couverture: MOIS.couverture,
    titre: MOIS.titre,
    ligne: parti ? `Séance ${jour} sur ${NB_SEANCES}` : `Un livre en ${NB_SEANCES} séances`,
    part: parti ? nbFaits(etat) / NB_SEANCES : null,
  };
};
