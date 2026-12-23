import donnees from './concentration.json';

// The guided month of the phone apps (owner's go, 23 Dec 2026, on the strategy
// « faire venir ceux qui paient »): one book of the library read in 30 sessions
// of less than ten minutes, one a day, each with one thing to do. The first is
// offered to everybody, without an account; the others come with Plus or its
// free trial. The site does not show it.
//
// Only numbers, titles and our own words are written here: the book's text
// stays in the private bucket (/api/catalogue), except the first session,
// offered, which ships with the app (public/mois).

/** [chapter, block]: chapter 1 is OEBPS/ch01.xhtml, block 0 its first heading. */
export type Repere = readonly [chapitre: number, bloc: number];

export interface Seance {
  jour: number;
  titre: string;
  /** One line, before listening. */
  accroche: string;
  /** The one thing to do today. */
  action: string;
  /** First and last blocks read, both included. */
  de: Repere;
  a: Repere;
  /** Passages left out, by number: Lis et Lead promises no healing by thought. */
  sans?: readonly Repere[];
  minutes: number;
}

export interface Mois {
  id: string;
  /** Its id in the library (libs/ouiread/catalogue.ts). */
  livre: string;
  titre: string;
  auteur: string;
  couverture: string;
  /** Blocks per chapter: a book cut differently must never be read askew. */
  blocs: readonly number[];
  seances: readonly Seance[];
}

export const MOIS = donnees as unknown as Mois;
export const NB_SEANCES = MOIS.seances.length;

/** The session offered to everybody. */
export const SEANCE_OFFERTE = 1;

export const seance = (jour: number): Seance | undefined => MOIS.seances[jour - 1];

export type VoixMois = 'claire' | 'mathieu';
export const VOIX_MOIS: Record<VoixMois, { nom: string; id: string }> = {
  // The two voices our books are read in (services/tts/fishVoices.ts).
  claire: { nom: 'Claire', id: 'da05ae30d8c0428eb47498df524e448c' },
  mathieu: { nom: 'Mathieu', id: 'b6efa2e7896645c28589046c576ddb2e' },
};
