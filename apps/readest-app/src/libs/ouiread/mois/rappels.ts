import { DUREE, jourIci, type Rappel } from '../rappel';
import { seance } from './mois';
import { type EtatMois, faiteLe, premierPaiement, prochaine } from './progression';

// The reminders of the guided month: one a day at most, at the hour the reader
// chose, for the next days only (libs/ouiread/rappel.ts says why they are worked
// out ahead). None on a day whose session is already heard. Two days before the
// free trial ends, that day's reminder says so instead; it comes even to a reader
// who wants no daily reminder, not to one who stopped the trial. Planned again once
// that hour is past, it may never have been seen: it comes the next day, unless the
// app said it meanwhile (utils/moisRappel.ts, finADire). The store is
// asked about that at each opening of the app (utils/moisAppli.ts, relireEssai);
// for a reader who stopped it there and did not come back, the text stays true.
// After the trial's end, none until the app is opened again.

const deux = (n: number) => String(n).padStart(2, '0');

/** Days between that reminder and the first payment. */
export const JOURS_AVANT_FIN = 2;

/**
 * From the first minute of the day before that reminder, the app speaks of a trial's
 * end, and the month's page shows where to stop it.
 */
export const debutDeLaFin = (fin: Date) =>
  new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - JOURS_AVANT_FIN - 1);

/** The first payment is so near that the reminder speaks of it. */
export const finProche = (e: EtatMois, maintenant: Date): boolean => {
  const fin = premierPaiement(e, maintenant);
  return !!fin && maintenant >= debutDeLaFin(fin);
};

/**
 * What follows a free trial. « Si »: stopped in the store, it may still be unknown
 * here, for want of a network. Taken with another phone, its price is not known.
 */
export const suiteEssai = (prix: string) =>
  `Si vous ne l’avez pas arrêté, votre abonnement commence ce jour-là${prix && ` : ${prix}`}.`;

export const TEXTES = {
  jour: (n: number, titre: string, minutes: number) => ({
    title: `Séance ${n} : ${titre}`,
    body: `${minutes} minutes, et c’est fait pour aujourd’hui.`,
  }),
  attend: (n: number, titre: string, minutes: number) => ({
    title: `Votre séance ${n} vous attend`,
    body: `${titre}. ${minutes} minutes, quand vous voulez.`,
  }),
  // With the date: it may be read a day late, on a phone that was off.
  essai: (jour: string, prix: string) => ({
    title: `Votre essai se termine le ${jour}`,
    body: `${suiteEssai(prix)} Pour l’arrêter à temps, touchez ici aujourd’hui.`,
  }),
};

/** « 30 décembre », on the phone's calendar. */
export const jourEnMots = (d: Date) =>
  d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

const heureChoisie = (e: EtatMois) => {
  const choisie = /^(\d\d):(\d\d)$/.exec(e.heure ?? '');
  return choisie && ([Number(choisie[1]), Number(choisie[2])] as const);
};
/** The trial's warning, for a reader without a daily reminder. */
const HEURE_ESSAI = [10, 0] as const;

const ICI = process.env['NEXT_PUBLIC_DIST_CHANNEL'] === 'appstore' ? 'ios' : 'android';
/** An iPhone's trial is stopped a day before its end (boutiqueAppli.ts, AVANT_LA_FIN). */
const margeDe = (e: EtatMois) => ((e.essai?.chez ?? ICI) === 'ios' ? 86_400_000 : 0);

/** When the reader is warned of the first payment; null when none is to come. */
export const avertissement = (e: EtatMois, maintenant: Date): Date | null => {
  const fin = premierPaiement(e, maintenant);
  if (!fin) return null;
  const [h, m] = heureChoisie(e) ?? HEURE_ESSAI;
  return new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - JOURS_AVANT_FIN, h, m);
};

/** Shown by the app itself on the day of the warning, or since. */
export const finDite = (e: EtatMois, quand: Date) => (e.essai?.dit ?? '') >= jourIci(quand);

const aLHeure = (jour: string, h: number, m: number) => `${jour}T${deux(h)}:${deux(m)}`;

export const planifierMois = (maintenant: Date, e: EtatMois): Rappel[] => {
  const [h, m] = heureChoisie(e) ?? HEURE_ESSAI;
  const n = heureChoisie(e) ? prochaine(e) : null;
  const s = n ? seance(n) : undefined;
  const fin = e.essai ? new Date(e.essai.fin) : null;
  const quandPrevenir = avertissement(e, maintenant);
  const prevenir = (at: string, fin: Date): Rappel => ({
    at,
    ...TEXTES.essai(jourEnMots(fin), e.essai!.prix),
    always: true,
    until: aLHeure(jourIci(fin), fin.getHours(), fin.getMinutes()),
  });
  const rappels: Rappel[] = [];
  let premier = true;
  let averti = false;
  for (let i = 0; i < DUREE; i++) {
    // From the calendar, not by adding 24 hours: the clocks change twice a year.
    const quand = new Date(
      maintenant.getFullYear(),
      maintenant.getMonth(),
      maintenant.getDate() + i,
      h,
      m,
    );
    if (quand <= maintenant) continue;
    if (fin && quand >= fin) break;
    const ici = jourIci(quand);
    const at = aLHeure(ici, h, m);
    if (fin && quandPrevenir && !averti) {
      const jour = jourIci(quandPrevenir);
      const manque =
        ici > jour &&
        !finDite(e, quandPrevenir) &&
        // Later than that, an iPhone's reader could only be told of a payment.
        fin.getTime() - quand.getTime() > margeDe(e);
      if (ici === jour || manque) {
        rappels.push(prevenir(at, fin));
        averti = true;
        premier = false;
        continue;
      }
    }
    if (!s || faiteLe(e, ici)) continue;
    const texte = premier ? TEXTES.jour : TEXTES.attend;
    rappels.push({ at, ...texte(s.jour, s.titre, s.minutes) });
    premier = false;
  }
  // A trial longer than these days: its warning is planned already, for the app may
  // not be opened again before it.
  if (fin && quandPrevenir && !averti && quandPrevenir > maintenant) {
    return [...rappels.slice(0, DUREE - 1), prevenir(aLHeure(jourIci(quandPrevenir), h, m), fin)];
  }
  return rappels;
};
