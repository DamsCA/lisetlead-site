import {
  avantLeDepart,
  BONUS_JOUR,
  mancheDu,
  moisOffert,
  SEUIL_JOUR,
  surInscription,
} from './defi';

// The daily reading reminder of the phone apps (owner's yes, 23 Dec 2026). The
// phone keeps it by itself (native-bridge, setReadingReminders): no server, no
// Google or Apple push. An iPhone runs none of our code when a notification
// appears, so the next days are worked out ahead, here, each time the app is
// opened and each time a minute counts.
//  - at 19:00 on the phone's clock, one a day at most;
//  - none on a day whose 15 minutes are done;
//  - DUREE days ahead only: a reader who no longer opens the app is left alone;
//  - in the week one signs up for a challenge, one evening invites a reader who has
//    not, and the first day that counts is announced (owner's yes, 2 Jan 2027).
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
  invitation: {
    title: 'Gagnez 1 mois de Lis et Lead Plus 🎁',
    body: 'Les inscriptions au défi sont ouvertes. Touchez pour vous inscrire.',
  },
  depart: {
    title: 'Le défi commence aujourd’hui 📖',
    body: `${SEUIL_JOUR} minutes de lecture, et votre premier jour compte.`,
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

/** The next evenings a reminder may come, built from the calendar, not by adding 24 hours: the clocks change twice a year. */
const soirs = (maintenant: Date) =>
  Array.from(
    { length: DUREE },
    (_, i) =>
      new Date(
        maintenant.getFullYear(),
        maintenant.getMonth(),
        maintenant.getDate() + i,
        HEURE_RAPPEL,
      ),
  ).filter((quand) => quand > maintenant);

/**
 * The evening that invites a reader who has not signed up, as a day of the phone's
 * calendar: the first one left before the challenge begins. `pris`: days already used.
 */
export const soirInvitation = (maintenant: Date, pris: string[] = []): string | null => {
  const soir = soirs(maintenant).find((quand) => {
    const manche = mancheDu(jourDefi(quand));
    return (
      moisOffert(manche) &&
      avantLeDepart(manche, jourDefi(quand)) &&
      // The one they have not signed up for is today's, not the next.
      manche.id === mancheDu(jourDefi(maintenant)).id &&
      !pris.includes(jourIci(quand))
    );
  });
  return soir ? jourIci(soir) : null;
};

export const planifier = (
  maintenant: Date,
  fait: JourFait | null,
  invitation: string | null = null,
): Rappel[] => {
  const rappels: Rappel[] = [];
  for (const quand of soirs(maintenant)) {
    const defi = jourDefi(quand);
    const ici = jourIci(quand);
    const at = `${ici}T${deux(HEURE_RAPPEL)}:00`;
    // Said once, also to someone who has read that day.
    if (ici === invitation) {
      rappels.push({ at, ...TEXTES.invitation });
      continue;
    }
    // Done for the challenge, or read today by the phone's calendar. Minutes
    // read just after midnight, east of London, still went to the day before.
    if (fait && (fait.defi === defi || (fait.ici === ici && fait.defi >= ici))) continue;
    const manche = mancheDu(defi);
    // The series is still alive only if the challenge's day before was done.
    const veille = jourDefi(new Date(Date.parse(`${defi}T00:00:00Z`) - 86_400_000));
    const textes =
      defi === manche.debut && surInscription(manche)
        ? TEXTES.depart
        : fait?.defi === veille
          ? TEXTES.serie
          : avantLeDepart(manche, defi)
            ? TEXTES.sansPoints
            : TEXTES.reprise;
    rappels.push({ at, ...textes });
  }
  return rappels;
};
