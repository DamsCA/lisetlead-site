/**
 * Pages made only of text (owner's ask of 27 Nov 2026, search engines and AI
 * assistants): components/Providers.tsx draws them as they are, on the server
 * too, without waiting for the reader's engine, which only starts in the
 * browser (robots that do not run JavaScript would see an empty page).
 */
const PAGES_DE_TEXTE = new Set([
  '/decouvrir',
  '/offerts',
  '/bibliotheque',
  '/defi',
  '/defi/reglement',
  // The letter's unsubscribe page (libs/ouiread/lettre.ts): a plain page, no app windows.
  '/nouvelles/desinscription',
]);

/** Every page under these: the page of each book of the library (5 Dec 2026). */
const DOSSIERS_DE_TEXTE = ['/bibliotheque/'];

export const estPageDeTexte = (chemin: string | null | undefined): boolean => {
  const page = (chemin ?? '').replace(/\/$/, '');
  return PAGES_DE_TEXTE.has(page) || DOSSIERS_DE_TEXTE.some((d) => page.startsWith(d));
};
