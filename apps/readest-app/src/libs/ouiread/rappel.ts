import { avantLeDepart, BONUS_JOUR, mancheDu, SEUIL_JOUR } from './defi';

// The daily reading reminder of the phone apps (owner's yes, 23 Dec 2026). The
// phone keeps it by itself (native-bridge, setReadingReminders): no server, no
// Google or Apple push. An iPhone runs none of our code when a notification
// appears, so the next days are worked out ahead, here, each time the app is
// opened and each time a minute counts.
//  - at 19:00 on the phone's clock, one a day at most;
//  - none on a day whose 15 minutes are done;
//  - DUREE days ahead only: a reader who no longer opens the app is left alone.
// Texts approved by the owner word for word: do not change them without asking.

export const HEURE_RAPPEL = 19;
export const DUREE = 7;

export const TEXTES = {
  serie: {
    title: 'C’est l’heure de lire 📖',
    body: `${SEUIL_JOUR} minutes aujourd’hui, et votre série continue.`,
  },
  reprise: {
    title: 'Votre livre vous attend 📖',
    body: `${SEUIL_JOUR} minutes de lecture aujourd’hui, et vous gagnez ${BONUS_JOUR} points de plus au défi.`,
  },
  // The same words without their second half: no day counts before a round begins.
  sansPoints: {
    title: 'Votre livre vous attend 📖',
    body: `${SEUIL_JOUR} minutes de lecture aujourd’hui.`,
  },
} as const;

/** One notification. `at` is a time on the phone's own clock: 2026-12-23T19:00. */
export type Rappel = {
  at: string;
  title: string;
  body: string;
  /** Shown even while the app is in use; the others are then of no use. */
  always?: boolean;
  /** Still shown until then, on an Android phone that was off at that time. */
  until?: string;
};

/** The last day whose 15 minutes were done: on the phone's calendar, and the challenge's (UTC). */
export type JourFait = { ici: string; defi: string };

const deux = (n: number) => String(n).padStart(2, '0');

/** The day on the phone's calendar. */
export const jourIci = (d: Date) =>
  `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;

/** The day of the challenge (libs/ouiread/defi.ts counts in UTC). */
export const jourDefi = (d: Date) => d.toISOString().slice(0, 10);

export const jourFaitLe = (d: Date): JourFait => ({ ici: jourIci(d), defi: jourDefi(d) });

export const planifier = (maintenant: Date, fait: JourFait | null): Rappel[] => {
  const rappels: Rappel[] = [];
  for (let i = 0; i < DUREE; i++) {
    // Built from the calendar, not by adding 24 hours: the clocks change twice a year.
    const quand = new Date(
      maintenant.getFullYear(),
      maintenant.getMonth(),
      maintenant.getDate() + i,
      HEURE_RAPPEL,
    );
    if (quand <= maintenant) continue;
    const defi = jourDefi(quand);
    const ici = jourIci(quand);
    // Done for the challenge, or read today by the phone's calendar. Minutes
    // read just after midnight, east of London, still went to the day before.
    if (fait && (fait.defi === defi || (fait.ici === ici && fait.defi >= ici))) continue;
    // The series is still alive only if the challenge's day before was done.
    const veille = jourDefi(new Date(Date.parse(`${defi}T00:00:00Z`) - 86_400_000));
    const textes =
      fait?.defi === veille
        ? TEXTES.serie
        : avantLeDepart(mancheDu(defi), defi)
          ? TEXTES.sansPoints
          : TEXTES.reprise;
    rappels.push({ at: `${ici}T${deux(HEURE_RAPPEL)}:00`, ...textes });
  }
  return rappels;
};
