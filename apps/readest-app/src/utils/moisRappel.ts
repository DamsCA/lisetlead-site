import {
  commence,
  type EtatMois,
  essaiEnCours,
  premierPaiement,
  prochaine,
} from '@/libs/ouiread/mois/progression';
import { JOURS_AVANT_FIN, planifierMois } from '@/libs/ouiread/mois/rappels';
import type { Rappel } from '@/libs/ouiread/rappel';
import { changerMois, estPlus, garderMois, lireMois } from '@/utils/moisAppli';

/** The reader chose an hour for their sessions, and there is one left that is open. */
const chaqueJour = (e: EtatMois) =>
  !!e.heure && prochaine(e) !== null && (!!e.essai || estPlus(localStorage.getItem('token')));

/**
 * The warning before a free trial ends with a payment. The offer promised it: it
 * comes whatever else is off.
 */
export const rappelEssai = (): Rappel[] => {
  const maintenant = new Date();
  const e = lireMois();
  return e && premierPaiement(e, maintenant)
    ? planifierMois(maintenant, { ...e, heure: null })
    : [];
};

/**
 * What the guided month has to say in the coming days, or null when there is none
 * on this phone. `quotidien`: its sessions are reminded each day, and the
 * challenge's reminder (utils/rappelAppli.ts) leaves them its place.
 */
export const rappelsDuMois = (): { quotidien: boolean; rappels: Rappel[] } | null => {
  const maintenant = new Date();
  let e = lireMois();
  if (!e || !(commence(e) || e.essai || e.heure)) return null;
  if (e.essai && !essaiEnCours(e, maintenant)) e = changerMois((x) => ({ ...x, essai: null }));
  const quotidien = chaqueJour(e);
  return { quotidien, rappels: quotidien ? planifierMois(maintenant, e) : rappelEssai() };
};

/** The daily reminder was turned off: the hour chosen in the month goes with it. */
export const oublierHeure = () => {
  const e = lireMois();
  if (e?.heure) garderMois({ ...e, heure: null });
};

/** Where a tap on the reminder leads. */
export const pageDuRappel = (): '/mois' | '/defi' => {
  const maintenant = new Date();
  const e = lireMois();
  const fin = e && premierPaiement(e, maintenant);
  const bientot =
    !!fin && fin.getTime() - maintenant.getTime() < (JOURS_AVANT_FIN + 1) * 86_400_000;
  return bientot || rappelsDuMois()?.quotidien ? '/mois' : '/defi';
};
