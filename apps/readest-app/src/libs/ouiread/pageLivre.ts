import { CATALOGUE, type LivreCatalogue } from './catalogue';
import sommaires from './sommaires.json';

/**
 * What the page of a book of the library says (app/bibliotheque/[livre]/page.tsx,
 * owner's go of 5 Dec 2026: « Oui, crée-les »).
 *
 * The chapters and the number of words come from the books the Plus readers get
 * (sommaires.json, written by ktaffilliate/lancement-lis-et-lead/catalogue/
 * sommaires_site.py): chapter titles cleaned for a public page, and none when a
 * book has fewer than three titled chapters (Le Fonceur only has I to V).
 */
export type SommaireLivre = { chapitres: string[]; mots: number };

const SOMMAIRES: Record<string, SommaireLivre> = sommaires;

/** Fewer titled chapters than this: the page shows none. */
const CHAPITRES_MINIMUM = 3;

/** An adult reads about 230 words a minute in French; the page says « environ ». */
const MOTS_PAR_MINUTE = 230;

export const livreParId = (id: string): LivreCatalogue | undefined =>
  CATALOGUE.find((l) => l.id === id);

export const chapitresDe = (id: string): string[] => {
  const chapitres = SOMMAIRES[id]?.chapitres ?? [];
  return chapitres.length >= CHAPITRES_MINIMUM ? chapitres : [];
};

/** « 55 min », « 1 h 45 », « 9 h » — rounded to 5 minutes, then to a quarter of an hour. */
export const dureeDeLecture = (mots: number): string => {
  const minutes = mots / MOTS_PAR_MINUTE;
  if (minutes < 57.5) return `${Math.max(5, Math.round(minutes / 5) * 5)} min`;
  let heures = Math.floor(minutes / 60);
  let reste = Math.round((minutes - heures * 60) / 15) * 15;
  if (reste === 60) {
    heures += 1;
    reste = 0;
  }
  return reste ? `${heures} h ${reste}` : `${heures} h`;
};

export const lectureDe = (id: string): string | null => {
  const mots = SOMMAIRES[id]?.mots;
  return mots ? dureeDeLecture(mots) : null;
};

/** The browser tab and search result title. */
export const titreDe = (l: LivreCatalogue): string =>
  `${l.title}, de ${l.author}, en français — Lis et Lead`;

/** The search result text: the original title first, for those who search it in English. */
export const descriptionDe = (l: LivreCatalogue): string =>
  `${l.title} (« ${l.original} »), de ${l.author}, traduit en français. ${l.resume}`;

/**
 * Other books to open from this one: the author's other books, then the next
 * books of the library, in its own order. Each page links to others, so a search
 * engine that finds one finds them all.
 */
export const suggestionsDe = (
  l: LivreCatalogue,
  combien = 4,
): { memeAuteur: LivreCatalogue[]; autres: LivreCatalogue[] } => {
  const memeAuteur = CATALOGUE.filter((x) => x.author === l.author && x.id !== l.id).slice(
    0,
    combien,
  );
  const depart = CATALOGUE.findIndex((x) => x.id === l.id);
  const autres: LivreCatalogue[] = [];
  for (let i = 1; i < CATALOGUE.length && autres.length < combien; i++) {
    const x = CATALOGUE[(depart + i) % CATALOGUE.length]!;
    if (x.author !== l.author) autres.push(x);
  }
  return { memeAuteur, autres };
};

/** Questions people ask about a book, answered on its page (and for AI assistants). */
export const questionsDe = (l: LivreCatalogue): Array<[string, string]> => [
  [
    `Qui a écrit « ${l.title} » ?`,
    `${l.author}. Le titre original, en anglais, est « ${l.original} »${
      l.year ? `, paru en ${l.year}` : ''
    }. Lis et Lead l’a traduit en français.`,
  ],
  [
    `Comment lire « ${l.title} » en français ?`,
    'Dans Lis et Lead : touchez « Lire ce livre ». Il est inclus dans l’abonnement Lis et Lead Plus, sur votre téléphone comme sur votre ordinateur.',
  ],
  ['Peut-on l’écouter ?', 'Oui. La liseuse peut vous le lire à voix haute, en français.'],
];
