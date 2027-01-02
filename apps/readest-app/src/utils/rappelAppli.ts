import { isTauriAppPlatform } from '@/services/environment';
import { aujourdhui, mancheDu, SEUIL_JOUR } from '@/libs/ouiread/defi';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import {
  DUREE,
  jourDefi,
  type JourFait,
  jourFaitLe,
  jourIci,
  planifier,
  type Rappel,
  soirInvitation,
} from '@/libs/ouiread/rappel';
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
/** The reader asked for this one, the challenge's: the guided month has its own hour. */
const CLE_DEFI = 'lel-rappel-defi';

const lire = (cle: string) => {
  try {
    return localStorage.getItem(cle) === '1';
  } catch {
    return false;
  }
};
const noterDefi = (voulu: boolean) => {
  try {
    if (voulu) localStorage.setItem(CLE_DEFI, '1');
    else localStorage.removeItem(CLE_DEFI);
  } catch {
    // No storage: only the month's reminders are planned.
  }
};

const duMois = () => (MOIS_POSSIBLE ? import('@/utils/moisRappel') : null);

const jourFait = (): JourFait | null => {
  try {
    const j = JSON.parse(localStorage.getItem(CLE_JOUR_FAIT) || 'null') as JourFait | null;
    return j?.ici && j.defi ? j : null;
  } catch {
    return null;
  }
};

/** Whether the reader has signed up for the round, and the evening chosen to invite them. */
const CLE_INVITATION = 'lel-rappel-invitation';
type Invitation = { manche: string; inscrit: boolean; soir?: string };
const lireInvitation = (): Invitation | null => {
  try {
    const i = JSON.parse(localStorage.getItem(CLE_INVITATION) || 'null') as Invitation | null;
    return i?.manche === mancheDu(aujourdhui()).id ? i : null;
  } catch {
    return null;
  }
};
const garderInvitation = (i: Invitation) => {
  try {
    localStorage.setItem(CLE_INVITATION, JSON.stringify(i));
    return true;
  } catch {
    return false; // No storage: no invitation, rather than one each evening.
  }
};

/** The evening of the invitation: once chosen it does not move, and it comes once. */
const soirDInvitation = (maintenant: Date, pris: string[]): string | null => {
  const i = lireInvitation();
  if (!i || i.inscrit) return null;
  if (i.soir) return i.soir;
  const soir = soirInvitation(maintenant, pris);
  return soir && garderInvitation({ ...i, soir }) ? soir : null;
};

/** The hours the phone was last given, « 2026-12-28T10:00 ». */
const CLE_CONFIES = 'lel-rappel-confies';
/** Those of today that are past: this day has had its reminder. */
const dejaVenus = (): string[] => {
  const maintenant = new Date();
  try {
    const confies = JSON.parse(localStorage.getItem(CLE_CONFIES) || '[]') as string[];
    return confies.filter((at) => at.startsWith(jourIci(maintenant)) && new Date(at) <= maintenant);
  } catch {
    return [];
  }
};
const confier = (enabled: boolean, reminders: Rappel[]) => {
  try {
    const heures = [...dejaVenus(), ...reminders.map((r) => r.at)];
    localStorage.setItem(CLE_CONFIES, JSON.stringify(heures));
  } catch {
    // No storage: a day may have the challenge's reminder after another one.
  }
  return setReadingReminders({ enabled, reminders });
};

/** Kept here: the phone says « opened » once, to whoever asks first. */
let ouvertParRappel = false;
const lireEtat = async () => {
  const etat = await readingReminderState();
  if (etat.opened) ouvertParRappel = true;
  return etat;
};

/** Nothing but the end of a free trial, which was promised to be announced. */
const garderEssai = async () => {
  const reminders = (await duMois())?.rappelEssai() ?? [];
  return confier(reminders.length > 0, reminders);
};

const planifierIci = async () => {
  if (lire(CLE_SUSPENDU)) return garderEssai();
  const mois = (await duMois())?.rappelsDuMois() ?? null;
  // Never a month here: reminders that are on can only be the challenge's.
  if (!mois && !localStorage.getItem('lel-mois')) noterDefi(true);
  // A reader in the guided month (app/mois) is told about it, at the hour chosen
  // there, instead of the challenge: one reminder a day in all.
  let reminders: Rappel[] = mois?.rappels ?? [];
  if (!mois?.quotidien && lire(CLE_DEFI)) {
    const pris = [...reminders.map((r) => r.at), ...dejaVenus()].map((at) => at.slice(0, 10));
    if (mois?.annonce) pris.push(mois.annonce);
    const maintenant = new Date();
    const invitation = soirDInvitation(maintenant, pris);
    const defi = planifier(maintenant, jourFait(), invitation).filter(
      (r) => !pris.includes(r.at.slice(0, 10)),
    );
    // The phone takes DUREE of them: never at the cost of the month's.
    reminders = [...reminders, ...defi.slice(0, DUREE - reminders.length)].sort((a, b) =>
      a.at.localeCompare(b.at),
    );
  }
  return confier(true, reminders);
};

/**
 * The month went on, or its hour changed: planned again, when reminders are on. The
 * end of a free trial is planned as soon as the phone allows it, also for a reader who
 * wants no daily reminder.
 */
export const replanifierRappel = async () => {
  if (!isTauriAppPlatform()) return;
  try {
    const { enabled, permission } = await lireEtat();
    if (enabled) await planifierIci();
    else if (permission === 'granted' && (await duMois())?.rappelEssai().length) {
      await garderEssai();
    }
  } catch {
    // An app from before the reminder.
  }
};

/** What the server says: the reader has signed up for this round, or not. */
export const noterInscription = async (inscrit: boolean) => {
  if (!isTauriAppPlatform()) return;
  const avant = lireInvitation();
  if (avant?.inscrit === inscrit) return;
  const manche = mancheDu(aujourdhui()).id;
  if (garderInvitation({ ...avant, manche, inscrit })) await replanifierRappel();
};

export type EtatRappel = 'indisponible' | 'bloquees' | 'actives' | 'a_proposer';

export const etatRappel = async (): Promise<EtatRappel> => {
  try {
    const { enabled, permission } = await lireEtat();
    if (permission === 'denied') return 'bloquees';
    return enabled && permission === 'granted' ? 'actives' : 'a_proposer';
  } catch {
    return 'indisponible'; // An app from before the reminder.
  }
};

/**
 * The same for the screens that offer the daily reminder: « actives » only when one
 * really comes each day. The end of a trial alone is not that.
 */
export const etatRappelQuotidien = async () => {
  const etat = await etatRappel();
  if (etat !== 'actives' || lire(CLE_DEFI)) return etat;
  const mois = (await duMois())?.rappelsDuMois();
  if (mois) return mois.quotidien ? etat : 'a_proposer';
  // Still on after a trial's end, which is over; with no month at all, for the challenge.
  return localStorage.getItem('lel-mois') ? 'a_proposer' : etat;
};

/**
 * Asks the phone (its own window, the first time), then plans the next days.
 * `defi`: the reader asks for the challenge's reminder, not only for the month's.
 */
export const activerRappel = async (defi = false): Promise<'actives' | 'refusees' | 'erreur'> => {
  try {
    const { permission } = await requestReadingReminderPermission();
    if (permission !== 'granted') return 'refusees';
    if (defi) noterDefi(true);
    await planifierIci();
    return 'actives';
  } catch {
    return 'erreur';
  }
};

/** No daily reminder any more, the challenge's or the month's. */
export const couperRappel = async () => {
  try {
    noterDefi(false);
    (await duMois())?.oublierHeure();
    await garderEssai();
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
  await replanifierRappel();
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

/**
 * Signed out: minutes no longer count, so the reminder waits for the next sign-in.
 * A free trial goes on in the store all the same: its end is still announced.
 */
export const suspendreRappel = async () => {
  if (!isTauriAppPlatform()) return;
  try {
    localStorage.removeItem(CLE_JOUR_FAIT);
    if (!(await lireEtat()).enabled) return;
    localStorage.setItem(CLE_SUSPENDU, '1');
    await garderEssai();
  } catch {
    // An app from before the reminder.
  }
};

export const reprendreRappel = async () => {
  if (!isTauriAppPlatform()) return;
  try {
    if (!lire(CLE_SUSPENDU)) return;
    localStorage.removeItem(CLE_SUSPENDU);
    await planifierIci();
  } catch {
    // An app from before the reminder.
  }
};
