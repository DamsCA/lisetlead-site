import { isWebAppPlatform } from '@/services/environment';

// The Plus offer, shown at the moment a free reader reaches what Plus gives
// (owner's « fais ton plan », 29 Nov 2026: in 7 days 0 reader had seen the
// offer from a book — the free taste ended on a 10-second toast with no button).
// Three moments: the monthly taste of the premium voices is used, the daily AI
// translation is used, a book of the Lis et Lead library is reserved to Plus.
// components/OffrePlus.tsx draws it.

export const OFFRE_PLUS = 'lel-offre-plus';
/** Bought on the account page, with free days: the window says when they end. */
export const PLUS_OUVERT = 'lel-plus-ouvert';

export type RaisonOffre = 'voix' | 'traduction' | 'livre';

export interface DetailOffre {
  raison: RaisonOffre;
  /** First name of the premium voice that was reading (« Claire »). */
  voix?: string;
  /** Title of the book reserved to Plus. */
  livre?: string;
  /** Its id in the library (libs/ouiread/catalogue.ts), to sell it on its own. */
  id?: string;
}

/** The window comes back at most once a day for the same reason: never a nag. */
const PAUSE_MS = 20 * 3600 * 1000;
const cle = (raison: RaisonOffre) => `lel-offre-plus-${raison}`;

const enPause = (raison: RaisonOffre) => {
  if (raison === 'livre') return false; // the reader asked for that book: always answer.
  try {
    return Date.now() - Number(localStorage.getItem(cle(raison)) || 0) < PAUSE_MS;
  } catch {
    return false;
  }
};

// Where Plus can be bought: the site (Stripe), and the Google Play and App Store
// apps (the store). Until 1.1.8 the apps were left out by mistake: their readers
// only got a toast, or the account page.
const STORE_APP = ['playstore', 'appstore'].includes(process.env['NEXT_PUBLIC_DIST_CHANNEL'] ?? '');

/** Whether the window would open now (once a day per reason). */
export const peutOffrirPlus = (raison: RaisonOffre) =>
  typeof window !== 'undefined' && (isWebAppPlatform() || STORE_APP) && !enPause(raison);

/**
 * Opens the Plus window. Returns false when it will not open (another platform,
 * or already shown today for this reason): the caller then keeps its own toast.
 */
export const offrirPlus = (detail: DetailOffre): boolean => {
  if (!peutOffrirPlus(detail.raison)) return false;
  if (detail.raison !== 'livre') {
    try {
      localStorage.setItem(cle(detail.raison), String(Date.now()));
    } catch {
      // Private mode: the window may come back sooner, nothing else.
    }
  }
  window.dispatchEvent(new CustomEvent<DetailOffre>(OFFRE_PLUS, { detail }));
  return true;
};

/** « Claire (voix premium) » → « Claire ». */
export const prenomVoix = (nom: string | undefined) =>
  nom ? nom.replace(/\s*\(.*\)\s*$/, '').trim() || undefined : undefined;
