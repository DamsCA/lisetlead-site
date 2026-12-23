import {
  commence,
  type EtatMois,
  essaiEnCours,
  etatVide,
  premierPaiement,
  prochaine,
} from '@/libs/ouiread/mois/progression';
import {
  avertissement,
  debutDeLaFin,
  finDite,
  finProche,
  jourEnMots,
  planifierMois,
  suiteEssai,
} from '@/libs/ouiread/mois/rappels';
import { jourIci, type Rappel } from '@/libs/ouiread/rappel';
import { lecteurIci } from '@/utils/lecteurIci';
import { changerMois, estPlus, garderMois, lireMois, relireEssai } from '@/utils/moisAppli';
import { type EtatRappel, etatRappel, replanifierRappel } from '@/utils/rappelAppli';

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

export interface Annonce {
  /** « 28 décembre »; empty when no notification is to come any more. */
  le: string;
  /** Whether the phone may show it. */
  etat: EtatRappel;
  /** Stopped already: nothing is to be paid. */
  arrete?: boolean;
}

/**
 * A free trial has begun, in the month or anywhere else in the app: its end is noted,
 * whether or not the reader has begun a month, and planned at once. The app may be
 * closed now, and not opened again before that end. Null: there was none after all.
 */
export const noterEssai = async (essai: EtatMois['essai']): Promise<Annonce> => {
  const moi = lecteurIci();
  const note = essaiEnCours(lireMois() ?? etatVide(''), new Date());
  const autrui = !!note?.de && note.de !== moi;
  // Another reader's, taken with this phone: the offer promised them that warning. This
  // one was taken elsewhere, where it is announced.
  if (essai?.chez && autrui && !note.arrete) return { le: '', etat: await etatRappel() };
  changerMois((e) => {
    // Free days are given once: the reader's, noted already, are these. Their price is
    // kept (see Achat), and that they were stopped, or their end said.
    const avant = autrui ? null : essaiEnCours(e, new Date());
    return {
      ...e,
      essai: essai && {
        ...avant,
        ...essai,
        prix: essai.prix || (avant?.prix ?? ''),
        // This phone's store has it, whatever our server says after.
        chez: avant && !avant.chez ? undefined : essai.chez,
        ...(moi && { de: moi }),
      },
    };
  });
  // At once: the app may be closed before the store has answered.
  await replanifierRappel();
  // Our check may come long after the purchase: it may have been stopped since. Our
  // server has just said that one taken elsewhere is not.
  if (essai && !lireMois()?.essai?.chez)
    await Promise.race([relireEssai(), new Promise((r) => setTimeout(r, 2000))]);
  const arrete = !!lireMois()?.essai?.arrete;
  if (arrete) await replanifierRappel();
  const at = rappelEssai()[0]?.at;
  return {
    le: at ? jourEnMots(new Date(at)) : '',
    etat: await etatRappel(),
    ...(arrete && { arrete }),
  };
};

interface DuMois {
  quotidien: boolean;
  rappels: Rappel[];
  annonce?: string;
}

/**
 * What the guided month has to say in the coming days, or null when there is none
 * on this phone. `quotidien`: its sessions are reminded each day, and the
 * challenge's reminder (utils/rappelAppli.ts) leaves them its place. `annonce`: the
 * day of the warning before a trial's end, also once its hour is past: that day has
 * no other reminder.
 */
export const rappelsDuMois = (): DuMois | null => {
  const maintenant = new Date();
  let e = lireMois();
  if (!e || !(commence(e) || e.essai || e.heure)) return null;
  if (e.essai && !essaiEnCours(e, maintenant)) e = changerMois((x) => ({ ...x, essai: null }));
  const quotidien = chaqueJour(e);
  const quand = avertissement(e, maintenant);
  return {
    quotidien,
    rappels: quotidien ? planifierMois(maintenant, e) : rappelEssai(),
    ...(quand && { annonce: jourIci(quand) }),
  };
};

export interface FinADire {
  /** « 30 décembre ». */
  jour: string;
  /** What comes then, unless it was stopped, and at what price. */
  suite: string;
}

/**
 * The end of a free trial, when the app has to say it itself (components/
 * RappelLecture): its hour is past, and the reader saw it nowhere in the app. An
 * opening wipes the phone's notification, and one just after that hour keeps it from
 * coming at all. `leTelephone`: the phone may show it. Where it may not, the app says
 * it as soon as it is opened, from the day before: there may be no other opening.
 */
export const finADire = (leTelephone: boolean): FinADire | null => {
  const maintenant = new Date();
  const e = lireMois();
  const quand = e && avertissement(e, maintenant);
  if (!e?.essai || !quand) return null;
  const depuis = leTelephone ? quand : debutDeLaFin(new Date(e.essai.fin));
  if (depuis > maintenant || finDite(e, depuis)) return null;
  return { jour: jourEnMots(new Date(e.essai.fin)), suite: suiteEssai(e.essai.prix) };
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
