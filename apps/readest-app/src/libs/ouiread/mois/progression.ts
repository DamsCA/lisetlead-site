import { jourIci } from '../rappel';
import { NB_SEANCES, type VoixMois } from './mois';

// Where a reader is in his guided month. Pure: utils/moisAppli.ts keeps it.
// Days are the phone's own calendar days (2026-12-23). A session a day is what
// we offer; nothing stops a reader who wants the next one at once, and a missed
// day takes nothing away.

export type Motif = 'temps' | 'concentration' | 'finir';

export interface EtatMois {
  v: 1;
  /** Which month: libs/ouiread/mois/mois.ts. */
  id: string;
  /** Came in through the first opening of the app, not from the videos. */
  accueil: boolean;
  motif: Motif | null;
  /** Sessions heard to the end: number -> day. */
  faits: Record<string, string>;
  /** « C’est fait ? », the action of a session: number -> held or not. */
  actions: Record<string, boolean>;
  /** Where the last session stopped: which request, and at which second of it. */
  reprise: { jour: number; unite: number; s: number } | null;
  voix: VoixMois;
  vitesse: number;
  /** The reminder's time on the phone's clock, « 07:30 »; null without one. */
  heure: string | null;
  /**
   * The free trial under way: its end (ISO), and what comes after, in words.
   * `arrete`: stopped in the store, so that nothing comes after. `dit`: the last day
   * the app itself showed the reader when it ends. `de`: whose account has it: two
   * readers may share a phone. `chez`: taken with another phone, in this store, says
   * our server; this phone's own knows nothing of it.
   */
  essai: {
    fin: string;
    prix: string;
    arrete?: boolean;
    dit?: string;
    de?: string;
    chez?: 'ios' | 'android';
  } | null;
}

export const etatVide = (id: string): EtatMois => ({
  v: 1,
  id,
  accueil: false,
  motif: null,
  faits: {},
  actions: {},
  reprise: null,
  voix: 'claire',
  vitesse: 1,
  heure: null,
  essai: null,
});

export const nbFaits = (e: EtatMois) => Object.keys(e.faits).length;

/** The free trial, while it lasts. */
export const essaiEnCours = (e: EtatMois, maintenant: Date) =>
  e.essai && new Date(e.essai.fin) > maintenant ? e.essai : null;

/** When the first payment comes: the trial's end, unless the reader stopped it. */
export const premierPaiement = (e: EtatMois, maintenant: Date): Date | null => {
  const essai = essaiEnCours(e, maintenant);
  return essai && !essai.arrete ? new Date(essai.fin) : null;
};

/** The next session to hear, or null once the book is read. */
export const prochaine = (e: EtatMois): number | null => {
  for (let j = 1; j <= NB_SEANCES; j++) if (!e.faits[j]) return j;
  return null;
};

export const commence = (e: EtatMois) => nbFaits(e) > 0 || !!e.reprise;

/** The last session finished on this day, or null. */
export const faiteLe = (e: EtatMois, jour: string): number | null => {
  const faites = Object.keys(e.faits)
    .map(Number)
    .filter((j) => e.faits[j] === jour);
  return faites.length ? Math.max(...faites) : null;
};

const veille = (jour: string) => {
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number];
  return jourIci(new Date(a, m - 1, j - 1, 12));
};

/** Days in a row with a session, today or up to yesterday. */
export const serie = (e: EtatMois, aujourdhui: string): number => {
  const jours = new Set(Object.values(e.faits));
  let jour = jours.has(aujourdhui) ? aujourdhui : veille(aujourdhui);
  let n = 0;
  while (jours.has(jour)) {
    n++;
    jour = veille(jour);
  }
  return n;
};

export const terminer = (e: EtatMois, jour: number, aujourdhui: string): EtatMois => ({
  ...e,
  faits: e.faits[jour] ? e.faits : { ...e.faits, [jour]: aujourdhui },
  reprise: e.reprise?.jour === jour ? null : e.reprise,
});

export const repondre = (e: EtatMois, jour: number, tenue: boolean): EtatMois => ({
  ...e,
  actions: { ...e.actions, [jour]: tenue },
});

/** From this hour, today's action is asked about. */
const HEURE_DU_SOIR = 18;

/**
 * The session whose action is still to be asked about: the latest one heard, in
 * the evening of its day or later. Only the latest: no pile of old questions.
 */
export const actionADemander = (e: EtatMois, maintenant: Date): number | null => {
  const faites = Object.keys(e.faits).map(Number);
  if (!faites.length) return null;
  const derniere = Math.max(...faites);
  if (derniere in e.actions) return null;
  const quand = e.faits[derniere]!;
  const ici = jourIci(maintenant);
  if (quand > ici) return null;
  return quand < ici || maintenant.getHours() >= HEURE_DU_SOIR ? derniere : null;
};

/** What the account keeps, so that a new phone finds the month again. Kept short: it travels in the sign-in token. */
export interface CopieMois {
  id: string;
  /** Day of the first session heard. */
  d: string;
  /** « 1:0,2:1,3:3 »: session, days after the first. */
  f: string;
  /** « 1,3 »: actions held. */
  t: string;
}

const enJours = (jour: string) => {
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number];
  return Math.round(Date.UTC(a, m - 1, j) / 86_400_000);
};
const depuisJours = (n: number) => new Date(n * 86_400_000).toISOString().slice(0, 10);

export const enCopie = (e: EtatMois): CopieMois | null => {
  const jours = Object.values(e.faits).sort();
  if (!jours.length) return null;
  const d = jours[0]!;
  return {
    id: e.id,
    d,
    f: Object.keys(e.faits)
      .map((j) => `${j}:${enJours(e.faits[j]!) - enJours(d)}`)
      .join(','),
    t: Object.keys(e.actions)
      .filter((j) => e.actions[j])
      .join(','),
  };
};

/** The phone's month completed with the account's. Never throws: the copy may be anything. */
export const avecCopie = (e: EtatMois, copie: unknown): EtatMois => {
  const c = copie as Partial<CopieMois> | null;
  if (!c || c.id !== e.id || typeof c.f !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(String(c.d))) {
    return e;
  }
  const faits = { ...e.faits };
  for (const paire of c.f.split(',')) {
    const [j, n] = paire.split(':').map(Number);
    if (!j || !Number.isInteger(j) || j > NB_SEANCES || !Number.isInteger(n) || n! < 0) continue;
    const jour = depuisJours(enJours(c.d!) + n!);
    if (!faits[j] || jour < faits[j]!) faits[j] = jour;
  }
  const actions = { ...e.actions };
  for (const j of String(c.t ?? '').split(',')) if (faits[j] && !(j in actions)) actions[j] = true;
  return { ...e, faits, actions };
};
