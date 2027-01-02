// The page a tapped notification asked for (components/RappelLecture.tsx). When the
// tap is what starts the app, the library is opening at the same moment and may be
// about to send the reader to the guided month (useMoisDabord): the tap comes first.

/** Long enough for a slow phone to open, short enough to mean this opening only. */
const DUREE_MS = 15_000;

let demande: { page: string; le: number } | null = null;

const chemin = (page: string) => page.split(/[?#]/)[0];

export const demanderPage = (page: string) => {
  demande = { page, le: Date.now() };
};

export const pageDemandee = (): string | null =>
  demande && Date.now() - demande.le < DUREE_MS ? demande.page : null;

/** The reader is there: whatever they open next is their own choice. */
export const pageAtteinte = (page: string | null) => {
  if (demande && chemin(demande.page) === page) demande = null;
};
