// How a reader of the challenge is written, on the leaderboard (ClassementDefi.tsx)
// and in the story of the results (BilanStory.tsx).

export const nom = (l: { pseudo: string | null }) => l.pseudo || 'Lecteur anonyme';

export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
/** « 1 106 »: a plain non-breaking space, where the narrow one all but closes up in our font. */
export const milliers = (n: number) => n.toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0');
export const enPoints = (n: number) => `${n.toLocaleString('fr-FR')} point${n > 1 ? 's' : ''}`;

/** « 45 min », « 9 h 39 ». */
export const duree = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const m = minutes % 60;
  return `${Math.floor(minutes / 60)} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`;
};

/** Gold, silver, bronze. */
export const MEDAILLES = ['#e8c06a', '#cfd8e6', '#dda274'];
export const FEU = '#ff9a3d';

// Without a photo, a letter on a colour of one's own.
const TEINTES = ['#4f7cd8', '#3f9c8f', '#c56a56', '#8a6bc9', '#b98a2e', '#4c93b8', '#b45c86'];
export const teinte = (texte: string) =>
  TEINTES[[...texte].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7) % TEINTES.length]!;
