// The page a tapped notification asked for (components/RappelLecture.tsx). When the
// tap is what starts the app, the library is opening at the same moment and is about
// to send the reader to the guided month (useMoisDabord): the tap comes first.

/** Long enough for a slow phone to open, short enough to mean this opening only. */
const DUREE_MS = 15_000;
/** The phone answers at once; should it not, the app opens as usual. */
const REPONSE_MS = 1500;

let demande: { page: string; le: number } | null = null;
let reponse: Promise<unknown> | null = null;

const chemin = (page: string) => page.split(/[?#]/)[0]!;

export const demanderPage = (page: string) => {
  // Already there, nothing opens. The library, it, may be about to leave for the month.
  if (chemin(page) === window.location.pathname && chemin(page) !== '/library') return;
  demande = { page, le: Date.now() };
};

export const pageDemandee = (): string | null =>
  demande && Date.now() - demande.le < DUREE_MS ? demande.page : null;

/** The reader is there: whatever they open next is their own choice. */
export const pageAtteinte = (page: string | null) => {
  if (demande && chemin(demande.page) === page) demande = null;
};

/** The phone is being asked which notification was tapped. */
export const telephoneInterroge = (r: Promise<unknown>) => {
  reponse = r;
};

/** The page a tap asked for, once the phone has said whether there was one. */
export const pageDuToucher = async (): Promise<string | null> => {
  if (reponse) {
    await Promise.race([reponse.catch(() => {}), new Promise((ok) => setTimeout(ok, REPONSE_MS))]);
  }
  return pageDemandee();
};
