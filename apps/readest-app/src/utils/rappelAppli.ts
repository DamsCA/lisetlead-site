import { isTauriAppPlatform } from '@/services/environment';
import { SEUIL_JOUR } from '@/libs/ouiread/defi';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import { jourDefi, type JourFait, jourFaitLe, planifier } from '@/libs/ouiread/rappel';
import {
  readingReminderState,
  requestReadingReminderPermission,
  setReadingReminders,
} from '@/utils/rappelNatif';

// The daily reading reminder in the phone apps (owner's yes, 23 Dec 2026). The
// days and texts are worked out in libs/ouiread/rappel.ts and handed to the
// phone, which shows them by itself. Offered by the same screens as the site's
// notifications (utils/notifications.ts). Nothing here does anything on the site.

const CLE_JOUR_FAIT = 'lel-rappel-jour-fait';
/** Set while the reader who asked for the reminder is signed out. */
const CLE_SUSPENDU = 'lel-rappel-suspendu';

const jourFait = (): JourFait | null => {
  try {
    const j = JSON.parse(localStorage.getItem(CLE_JOUR_FAIT) || 'null') as JourFait | null;
    return j?.ici && j.defi ? j : null;
  } catch {
    return null;
  }
};

/** Kept here: the phone says « opened » once, to whoever asks first. */
let ouvertParRappel = false;
const lireEtat = async () => {
  const etat = await readingReminderState();
  if (etat.opened) ouvertParRappel = true;
  return etat;
};

const planifierIci = async () => {
  // A reader in the guided month (app/mois) is told about it, at the hour chosen
  // there, instead of the challenge: one reminder a day in all.
  const duMois = MOIS_POSSIBLE && (await import('@/utils/moisRappel')).rappelsDuMois();
  return setReadingReminders({
    enabled: true,
    reminders: duMois || planifier(new Date(), jourFait()),
  });
};

/** The month went on, or its hour changed: planned again, when reminders are on. */
export const replanifierRappel = async () => {
  if (!isTauriAppPlatform()) return;
  try {
    if ((await lireEtat()).enabled) await planifierIci();
  } catch {
    // An app from before the reminder.
  }
};

export const etatRappel = async (): Promise<
  'indisponible' | 'bloquees' | 'actives' | 'a_proposer'
> => {
  try {
    const { enabled, permission } = await lireEtat();
    if (permission === 'denied') return 'bloquees';
    return enabled && permission === 'granted' ? 'actives' : 'a_proposer';
  } catch {
    return 'indisponible'; // An app from before the reminder.
  }
};

/** Asks the phone (its own window, the first time), then plans the next days. */
export const activerRappel = async (): Promise<'actives' | 'refusees' | 'erreur'> => {
  try {
    const { permission } = await requestReadingReminderPermission();
    if (permission !== 'granted') return 'refusees';
    await planifierIci();
    return 'actives';
  } catch {
    return 'erreur';
  }
};

export const couperRappel = async () => {
  try {
    await setReadingReminders({ enabled: false, reminders: [] });
    return true;
  } catch {
    return false;
  }
};

/**
 * The app was opened, or came back to the front (components/RappelLecture): the
 * next days are planned again from today. True when a reminder opened it.
 */
export const rafraichirRappel = async (): Promise<boolean> => {
  if (!isTauriAppPlatform()) return false;
  try {
    if ((await lireEtat()).enabled) await planifierIci();
  } catch {
    // An app from before the reminder.
  }
  const ouvert = ouvertParRappel;
  ouvertParRappel = false;
  return ouvert;
};

/**
 * The reader's day, as the server counts it: the minutes of the challenge's
 * day, and the days in a row when known. Kept even while the reminder is off,
 * so that it starts with the right text.
 */
export const noterLecture = async (minutes: number, serie = 0) => {
  if (!isTauriAppPlatform()) return;
  const maintenant = new Date();
  let fait: JourFait;
  if (minutes >= SEUIL_JOUR) fait = jourFaitLe(maintenant);
  else if (serie > 0) fait = jourFaitLe(new Date(maintenant.getTime() - 86_400_000));
  else return;
  // Noted once a day: the first time says on which day of the phone it was done.
  const avant = jourFait();
  if (avant && avant.defi >= fait.defi && avant.defi <= jourDefi(maintenant)) return;
  try {
    localStorage.setItem(CLE_JOUR_FAIT, JSON.stringify(fait));
  } catch {
    return; // No storage: the reminder comes even on a day already done.
  }
  try {
    if ((await lireEtat()).enabled) await planifierIci();
  } catch {
    // An app from before the reminder.
  }
};

/** Signed out: minutes no longer count, so the reminder waits for the next sign-in. */
export const suspendreRappel = async () => {
  if (!isTauriAppPlatform()) return;
  try {
    localStorage.removeItem(CLE_JOUR_FAIT);
    if (!(await lireEtat()).enabled) return;
    localStorage.setItem(CLE_SUSPENDU, '1');
    await couperRappel();
  } catch {
    // An app from before the reminder.
  }
};

export const reprendreRappel = async () => {
  if (!isTauriAppPlatform()) return;
  try {
    if (localStorage.getItem(CLE_SUSPENDU) !== '1') return;
    localStorage.removeItem(CLE_SUSPENDU);
    await planifierIci();
  } catch {
    // An app from before the reminder.
  }
};
