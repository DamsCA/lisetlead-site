import { isUpdateNewer } from '@/utils/version';

// The rules of the « Mise à jour » card (library/components/MiseAJour.tsx), kept
// apart from it so they can be tested on their own.

export const CLE_MISE_A_JOUR = 'lel-mise-a-jour';

const JOUR_MS = 86_400_000;
/** « Plus tard »: three days of peace. */
export const PAUSE_PLUS_TARD_MS = 3 * JOUR_MS;
/** Gone to the store: if the app is still the old one the next day, it says so again. */
export const PAUSE_BOUTIQUE_MS = JOUR_MS;

/** The version the reader answered about, and until when the card stays away. */
export type EtatMiseAJour = { version?: string; jusqua?: number };

/** Whether to announce `boutique`, the store's version, to an app at version `ici`.
 * A version newer than the one put off is announced at once. */
export const aAnnoncer = (
  ici: string,
  boutique: string | null | undefined,
  etat: EtatMiseAJour,
  maintenant: number,
) =>
  !!boutique &&
  isUpdateNewer(boutique, ici) &&
  !(etat.version === boutique && maintenant < (etat.jusqua ?? 0));
