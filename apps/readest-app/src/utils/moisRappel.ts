import {
  commence,
  type EtatMois,
  essaiEnCours,
  premierPaiement,
  prochaine,
} from '@/libs/ouiread/mois/progression';
import {
  avertissement,
  finDite,
  finProche,
  jourEnMots,
  planifierMois,
} from '@/libs/ouiread/mois/rappels';
import { jourIci, type Rappel } from '@/libs/ouiread/rappel';
import { changerMois, estPlus, garderMois, lireMois } from '@/utils/moisAppli';
import { replanifierRappel } from '@/utils/rappelAppli';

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

export interface FinADire {
  /** « 30 décembre ». */
  jour: string;
  /** « 59,99 € par an ». */
  prix: string;
}

/**
 * The end of a free trial, when the app has to say it itself (components/
 * RappelLecture): its hour is past, and the reader saw it nowhere in the app. An
 * opening wipes the phone's notification, and one just after that hour keeps it from
 * coming at all.
 */
export const finADire = (): FinADire | null => {
  const maintenant = new Date();
  const e = lireMois();
  const quand = e && avertissement(e, maintenant);
  if (!e?.essai || !quand || quand > maintenant || finDite(e, quand)) return null;
  return { jour: jourEnMots(new Date(e.essai.fin)), prix: e.essai.prix };
};

/** The reader sees it now: no need to say it again. */
export const noterFinDite = () => {
  const e = lireMois();
  const ici = jourIci(new Date());
  if (!e?.essai || e.essai.dit === ici) return;
  garderMois({ ...e, essai: { ...e.essai, dit: ici } });
  void replanifierRappel();
};

/** The daily reminder was turned off: the hour chosen in the month goes with it. */
export const oublierHeure = () => {
  const e = lireMois();
  if (e?.heure) garderMois({ ...e, heure: null });
};

/** Where a tap on the reminder leads. */
export const pageDuRappel = (): '/mois' | '/defi' => {
  const e = lireMois();
  return (e && finProche(e, new Date())) || rappelsDuMois()?.quotidien ? '/mois' : '/defi';
};
