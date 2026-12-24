import { invoke } from '@tauri-apps/api/core';

// The screens of the store apps are renewed without the stores (src-tauri/src/ecrans.rs).
// Calls to that native part; on the site, and in an app built without it, all of them do
// nothing.

export const ECRANS_RENOUVELABLES = ['playstore', 'appstore'].includes(
  process.env['NEXT_PUBLIC_DIST_CHANNEL'] ?? '',
);

export interface EtatEcrans {
  /** The screens in use: the minute they were built, 2612240530 for 24 Dec 2026, 05:30 UTC. */
  version: number;
  /** Those built into the app. */
  integree: number;
  /** Those of the next opening. */
  prete: number | null;
}

const demander = async <T>(commande: string, sinon: T): Promise<T> => {
  if (!ECRANS_RENOUVELABLES) return sinon;
  try {
    return (await invoke<T>(commande)) ?? sinon;
  } catch {
    return sinon; // Offline, or no answer: the screens in use stay.
  }
};

export const etatDesEcrans = () => demander<EtatEcrans | null>('ecrans_etat', null);

/** Downloads newer screens, if any. True when some are waiting. */
export const chercherEcrans = () => demander('ecrans_chercher', false);

/** Shows them now rather than at the next opening. The page goes away when it returns true. */
export const prendreEcrans = async () => {
  if (!(await demander('ecrans_appliquer', false))) return false;
  window.location.reload();
  return true;
};

/**
 * The page is up. Without this word, new screens are dropped and those from before come back;
 * the flag tells the native part's own watch in the page to stop (`GARDIEN`).
 */
export const ecransDebout = () => {
  (window as { __LEL_ECRANS_OK?: boolean }).__LEL_ECRANS_OK = true;
  void demander('ecrans_confirmer', null);
};

/** « 24 déc. 2026, 09:30 », in the reader's own time. */
export const dateDesEcrans = (version: number, langue = 'fr') => {
  const [an, mois, jour, heure, minute] = String(version).match(/\d\d/g)!.map(Number);
  return new Intl.DateTimeFormat(langue, { dateStyle: 'medium', timeStyle: 'short' }).format(
    Date.UTC(2000 + an!, mois! - 1, jour, heure, minute),
  );
};
