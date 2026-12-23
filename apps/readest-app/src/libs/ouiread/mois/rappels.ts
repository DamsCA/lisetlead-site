import { DUREE, jourIci, type Rappel } from '../rappel';
import { seance } from './mois';
import { type EtatMois, faiteLe, prochaine } from './progression';

// The reminders of the guided month: one a day at most, at the hour the reader
// chose, for the next days only (libs/ouiread/rappel.ts says why they are worked
// out ahead). None on a day whose session is already heard. Two days before the
// free trial ends, that day's reminder says so instead; it comes even to a reader
// who wants no daily reminder, not to one who stopped the trial. The store is
// asked about that at each opening of the app (utils/moisAppli.ts, relireEssai);
// for a reader who stopped it there and did not come back, the text stays true.
// After the trial's end, none until the app is opened again.

const deux = (n: number) => String(n).padStart(2, '0');

/** Days between that reminder and the first payment. */
export const JOURS_AVANT_FIN = 2;

export const TEXTES = {
  jour: (n: number, titre: string, minutes: number) => ({
    title: `Séance ${n} : ${titre}`,
    body: `${minutes} minutes, et c’est fait pour aujourd’hui.`,
  }),
  attend: (n: number, titre: string, minutes: number) => ({
    title: `Votre séance ${n} vous attend`,
    body: `${titre}. ${minutes} minutes, quand vous voulez.`,
  }),
  essai: (jour: string, prix: string) => ({
    title: 'Votre essai se termine dans 2 jours',
    body: `Si vous ne l’avez pas arrêté, votre abonnement commence le ${jour} : ${prix}. Pour l’arrêter à temps, touchez ici aujourd’hui.`,
  }),
};

/** « 30 décembre », on the phone's calendar. */
export const jourEnMots = (d: Date) =>
  d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });

/** The trial's warning, for a reader without a daily reminder. */
const HEURE_ESSAI = [10, 0] as const;

export const planifierMois = (maintenant: Date, e: EtatMois): Rappel[] => {
  const choisie = /^(\d\d):(\d\d)$/.exec(e.heure ?? '');
  const [h, m] = choisie ? [Number(choisie[1]), Number(choisie[2])] : HEURE_ESSAI;
  const n = choisie ? prochaine(e) : null;
  const s = n ? seance(n) : undefined;
  const fin = e.essai ? new Date(e.essai.fin) : null;
  const veilleFin =
    fin && !e.essai?.arrete && !Number.isNaN(fin.getTime())
      ? jourIci(new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() - JOURS_AVANT_FIN, 12))
      : null;
  const rappels: Rappel[] = [];
  let premier = true;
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
    const at = `${ici}T${deux(h)}:${deux(m)}`;
    if (fin && ici === veilleFin) {
      rappels.push({ at, ...TEXTES.essai(jourEnMots(fin), e.essai!.prix), always: true });
      premier = false;
      continue;
    }
    if (!s || faiteLe(e, ici)) continue;
    const texte = premier ? TEXTES.jour : TEXTES.attend;
    rappels.push({ at, ...texte(s.jour, s.titre, s.minutes) });
    premier = false;
  }
  return rappels;
};
