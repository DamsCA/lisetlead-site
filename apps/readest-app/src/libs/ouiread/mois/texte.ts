import { strFromU8, unzipSync } from 'fflate';
import type { FishWordTiming } from '@/services/tts/fishTimestamps';
import type { Mois, Seance } from './mois';

// From the book to what the voice says and the screen shows. The very same cut
// is used by the app and by the recordings made ahead of the readers
// (scripts/mois/), because a recording is found again by its exact text.

export interface Bloc {
  titre: boolean;
  texte: string;
}

/** A sentence on screen, lit while it is read. */
export interface Phrase {
  texte: string;
  titre: boolean;
  /** Which paragraph of the session it belongs to. */
  bloc: number;
}

/** One request to the voice: a paragraph or two, never cut inside a sentence. */
export interface Unite {
  dit: string;
  phrases: Phrase[];
}

const net = (t: string) =>
  t
    .replace(/[\u200b\u00ad\u2060\ufeff]/g, '')
    .replace(/\u2011/g, '-')
    .replace(/\*/g, '')
    .replace(/[ \t\r\n]+/g, ' ')
    .trim();

/** The chapters of a library book (ktaffilliate/…/catalogue/fabriquer_livre.py), in order. */
export const lireLivre = (epub: ArrayBuffer): Bloc[][] => {
  const fichiers = unzipSync(new Uint8Array(epub), {
    filter: (f) => /^OEBPS\/ch\d+\.xhtml$/.test(f.name),
  });
  return Object.keys(fichiers)
    .sort()
    .map((nom) => {
      const doc = new DOMParser().parseFromString(
        strFromU8(fichiers[nom]!),
        'application/xhtml+xml',
      );
      return Array.from(doc.querySelector('body')?.children ?? []).map((el) => ({
        titre: /^h[1-6]$/i.test(el.localName),
        texte: net(el.textContent ?? ''),
      }));
    });
};

/** Is this the book the month was cut from? */
export const memeDecoupe = (livre: Bloc[][], mois: Mois) =>
  livre.length === mois.blocs.length && livre.every((ch, i) => ch.length === mois.blocs[i]);

/** The blocks of one session, in order. */
export const blocsDe = (livre: Bloc[][], s: Seance): Bloc[] => {
  const sortie: Bloc[] = [];
  const sans = new Set((s.sans ?? []).map(([c, b]) => `${c}.${b}`));
  for (let c = s.de[0]; c <= s.a[0]; c++) {
    const chapitre = livre[c - 1] ?? [];
    const debut = c === s.de[0] ? s.de[1] : 0;
    const fin = c === s.a[0] ? s.a[1] : chapitre.length - 1;
    for (let b = debut; b <= fin; b++) {
      const bloc = chapitre[b];
      if (bloc?.texte && !sans.has(`${c}.${b}`)) sortie.push(bloc);
    }
  }
  return sortie;
};

// « M. Dupont », « J. P. Morgan », « etc. »: these dots end no sentence.
const ABREGE = /(?:^|[\s(«“'’])(?:[A-ZÀ-Ý]|M|MM|Mme|Mlle|Dr|St|Ste|p|ex|cf|n°|vol|chap)\.$/;

/** The sentences of a paragraph. Joined with a space, they give the paragraph back. */
export const enPhrases = (texte: string): string[] => {
  const phrases: string[] = [];
  // No look-behind: iPhones before iOS 16.4 refuse the whole script for one.
  const fin =
    /[.!?…]+(?:[\s\u00a0\u202f]?[»”")\]])*(\s+)(?=[«“"(—–-]?[\s\u00a0\u202f]?[\p{Lu}\d])/gu;
  let debut = 0;
  for (let m = fin.exec(texte); m; m = fin.exec(texte)) {
    const morceau = texte.slice(debut, m.index + m[0].length - m[1]!.length);
    if (ABREGE.test(morceau)) continue;
    phrases.push(morceau);
    debut = m.index + m[0].length;
  }
  if (debut < texte.length) phrases.push(texte.slice(debut));
  return phrases;
};

const ROMAINS: Record<string, number> = { I: 1, V: 5, X: 10, L: 50 };
const romain = (r: string) =>
  [...r].reduce((somme, l, i) => {
    const v = ROMAINS[l]!;
    return somme + (v < (ROMAINS[r[i + 1] ?? ''] ?? 0) ? -v : v);
  }, 0);

/** What the voice is given for a sentence: « Leçon IX » is said « Leçon 9 ». */
export const dire = (texte: string, titre = false) => {
  const t = texte
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/(le[cç]on|chapitre|partie)\s+([IVXL]+)\b/giu, (_, mot: string, r: string) =>
      /^[IVXL]+$/.test(r) ? `${mot} ${romain(r)}` : `${mot} ${r}`,
    )
    .replace(/\s*[–—]\s*/g, ', ')
    .replace(/\.{3,}|…/g, '…')
    .replace(/\s+/g, ' ')
    .trim();
  return titre && !/[.!?…:]$/.test(t) ? `${t}.` : t;
};

const UNITE_MIN = 250;
const UNITE_MAX = 900;

/** The requests of a session. A heading always goes with what follows it. */
export const enUnites = (blocs: Bloc[]): Unite[] => {
  const unites: Unite[] = [];
  let dits: string[] = [];
  let phrases: Phrase[] = [];
  let longueur = 0;
  const clore = () => {
    if (phrases.length) unites.push({ dit: dits.join('').trim(), phrases });
    dits = [];
    phrases = [];
    longueur = 0;
  };
  blocs.forEach((b, bloc) => {
    const seulsTitres = phrases.every((p) => p.titre);
    if (b.titre && !seulsTitres) clore();
    enPhrases(b.texte).forEach((texte, i) => {
      const dit = dire(texte, b.titre);
      if (longueur >= UNITE_MIN && longueur + dit.length > UNITE_MAX) clore();
      dits.push(`${phrases.length ? (i === 0 ? '\n' : ' ') : ''}${dit}`);
      phrases.push({ texte, titre: b.titre, bloc });
      longueur += dit.length + 1;
    });
    if (!b.titre && longueur >= UNITE_MIN) clore();
  });
  clore();
  // A last crumb joins the one before: a voice given three words reads them badly.
  const fin = unites[unites.length - 1];
  const avant = unites[unites.length - 2];
  if (fin && avant && fin.dit.length < 80) {
    unites.splice(-2, 2, {
      dit: `${avant.dit}\n${fin.dit}`,
      phrases: [...avant.phrases, ...fin.phrases],
    });
  }
  return unites;
};

/** What the voice ends a session with, phone in the pocket: the thing to do today. */
export const TITRE_ACTION = 'À faire aujourd’hui';

/** A whole session: its part of the book, then its action. */
export const unitesSeance = (blocs: Bloc[], s: Seance): Unite[] =>
  enUnites([...blocs, { titre: true, texte: TITRE_ACTION }, { titre: false, texte: s.action }]);

const lettres = (t: string) => t.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/** A word heard: how many letters, and when it starts, in seconds. */
export type MotEntendu = readonly [lettres: number, debut: number];

/** All we need of the voice's word timings to follow it on screen. */
export const compterMots = (mots: FishWordTiming[]): MotEntendu[] =>
  mots.map((m) => [lettres(m.text), Math.round(m.start * 100) / 100]);

/** When each sentence of a request starts in its recording, in seconds. */
export const debutsPhrases = (
  unite: Unite,
  mots: readonly MotEntendu[],
  duree: number,
): number[] => {
  const tailles = unite.phrases.map((p) => lettres(dire(p.texte, p.titre)));
  const total = tailles.reduce((a, b) => a + b, 0) || 1;
  // The voice's words drop the punctuation and may spell a number out: the place
  // in the text is matched in proportion of the letters.
  const totalMots = mots.reduce((a, [n]) => a + n, 0);
  const debuts: number[] = [];
  let avant = 0;
  let i = 0;
  let cumul = 0;
  for (const taille of tailles) {
    if (!totalMots) {
      debuts.push((avant / total) * duree);
    } else {
      const cible = (avant / total) * totalMots - 1.5;
      while (i < mots.length - 1 && cumul < cible) cumul += mots[i++]![0];
      debuts.push(Math.max(debuts[debuts.length - 1] ?? 0, mots[i]![1]));
    }
    avant += taille;
  }
  if (debuts.length) debuts[0] = 0;
  return debuts;
};

/** Which sentence is being read at this second. */
export const phraseA = (debuts: number[], s: number) => {
  let i = 0;
  while (i + 1 < debuts.length && s >= debuts[i + 1]! - 0.05) i++;
  return i;
};

/** The voice's pace, measured on our books: about 985 characters a minute. */
export const dureeEstimee = (unite: Unite) => (unite.dit.length / 985) * 60;
