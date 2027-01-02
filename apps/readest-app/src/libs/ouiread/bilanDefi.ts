import {
  BONUS_JOUR,
  compter,
  enDate,
  GAGNANTS,
  type Jour,
  joursPourGagner,
  type Manche,
  MINUTES_MAX_PAR_JOUR,
  moisOffert,
  SEUIL_JOUR,
  surInscription,
} from './defi';

/**
 * The end of a round of the reading challenge: who came first, second and third,
 * and a word for each reader from what they really read (owner's ask, 31 Dec 2026:
 * « il faudrait mettre comme une story dans l'application pour montrer qu'il y a le
 * premier, le deuxième et le troisième… l'écran de félicitations, c'est par rapport
 * à leur performance, à ce que tu as pu traquer… il faut être honnête, ils n'ont pas
 * été réguliers… et pour les autres, c'est un merci d'avoir participé »).
 *
 * The words are worked out here, on the server, from the days of the round alone:
 * the story (app/defi/BilanStory.tsx) and the e-mail (api/defi/bilan/messages) say
 * the same thing. No reader is named in this file: the repository is public.
 */

/** The rounds whose story he has read and approved: nothing opens without it. */
export const BILANS_VALIDES = new Set<string>(['2026-12']);

/** The book given to the winners, by round, once bought (one copy each). */
export type Prix = {
  titre: string;
  auteur: string;
  /**
   * The copies bought, one per winner: their name in the private bucket
   * (cadeaux/<fichier>.epub, -cover.png and .json) and their fingerprint, which
   * also goes in LIVRES_OFFERTS (livresFournis.ts). Empty until they are bought.
   */
  exemplaires: Array<{ fichier: string; hash: string }>;
  /** Written in English: the winners' e-mail then says how to read it in French. */
  enAnglais?: boolean;
};
export const PRIX: Record<string, Prix> = {
  '2026-12': {
    titre: 'Think and Grow Rich',
    auteur: 'Napoleon Hill',
    // Two copies of the same edition: one line each, the same file.
    exemplaires: [
      { fichier: 'prix-2026-12', hash: '02c45b538fc10078e13dd45cd52cf2d5' },
      { fichier: 'prix-2026-12', hash: '02c45b538fc10078e13dd45cd52cf2d5' },
    ],
    enAnglais: true,
  },
};

const UN_JOUR = 86_400_000;
const jourDe = (jour: string) => Date.parse(`${jour}T00:00:00Z`);

/** Every day of the round, first to last. */
export const joursDe = (manche: Pick<Manche, 'debut' | 'fin'>) => {
  const jours: string[] = [];
  for (let t = jourDe(manche.debut); t <= jourDe(manche.fin); t += UN_JOUR) {
    jours.push(new Date(t).toISOString().slice(0, 10));
  }
  return jours;
};

export type Performance = ReturnType<typeof compter> & {
  /** Days with at least a minute. */
  joursOuverts: number;
  /** Most days in a row with SEUIL_JOUR minutes. */
  serie: number;
  /** Days without a single minute after the last one, up to the end of the round. */
  silence: number;
  /** Minutes of each day of the round. */
  calendrier: number[];
};

export const performance = (manche: Manche, jours: Jour[]): Performance => {
  const minutes = new Map(jours.map((j) => [j.jour, Math.min(j.minutes, MINUTES_MAX_PAR_JOUR)]));
  const calendrier = joursDe(manche).map((j) => minutes.get(j) ?? 0);
  let serie = 0;
  let enCours = 0;
  for (const m of calendrier) {
    enCours = m >= SEUIL_JOUR ? enCours + 1 : 0;
    serie = Math.max(serie, enCours);
  }
  const dernier = calendrier.reduce((d, m, i) => (m > 0 ? i : d), -1);
  return {
    ...compter(jours),
    joursOuverts: calendrier.filter((m) => m > 0).length,
    serie,
    silence: dernier < 0 ? calendrier.length : calendrier.length - 1 - dernier,
    calendrier,
  };
};

/** The points of somebody who reads SEUIL_JOUR minutes every day of the round. */
export const pointsSansSauterUnJour = (manche: Manche) =>
  joursDe(manche).length * (SEUIL_JOUR + BONUS_JOUR);

/**
 * Who receives a book: the first GAGNANTS of the ranking who read enough days
 * (joursPourGagner). A place held by an account that takes no book gives none to
 * the next reader (owner's word, 31 Dec 2026: 2 books in December).
 */
export const gagnants = <T extends { id: string; joursLus: number }>(
  manche: Pick<Manche, 'id'>,
  classement: T[],
  sansLot: (id: string) => boolean,
) =>
  classement
    .filter((l) => l.joursLus >= joursPourGagner(manche))
    .slice(0, GAGNANTS)
    .filter((l) => !sansLot(l.id));

// ---------- The words ----------

// Non-breaking space: a number keeps its unit, « : » and « ? » their word.
const E = '\u00a0';
const pluriel = (n: number, mot: string) => `${n}${E}${mot}${n > 1 ? 's' : ''}`;

/** « 45 minutes », « 6 h 44 ». */
export const dureeEcrite = (minutes: number) => {
  if (minutes < 60) return pluriel(minutes, 'minute');
  const m = minutes % 60;
  return `${Math.floor(minutes / 60)}${E}h${m ? `${E}${String(m).padStart(2, '0')}` : ''}`;
};

/** « 1 190 », with a plain non-breaking space. */
const milliers = (n: number) => n.toLocaleString('fr-FR').replace(/\u202f/g, E);

const livresTermines = (n: number) => `${n}${E}livre${n > 1 ? 's' : ''} terminé${n > 1 ? 's' : ''}`;

const PLACES = [
  'Première',
  'Deuxième',
  'Troisième',
  'Quatrième',
  'Cinquième',
  'Sixième',
  'Septième',
  'Huitième',
  'Neuvième',
  'Dixième',
];
export const placeEcrite = (rang: number) =>
  PLACES[rang - 1] ? `${PLACES[rang - 1]} place` : `${rang}e place`;

export type Contexte = {
  rang: number;
  /** Receives a book. */
  gagnant: boolean;
  /** Receives a month of Plus. */
  mois?: boolean;
  /** Takes no book, whatever the place. */
  sansLot: boolean;
  participants: number;
  /** Readers who finished at least a book. */
  finisseurs: number;
  /** Readers with more days of SEUIL_JOUR minutes than this one. */
  plusReguliers: number;
  /** Days of SEUIL_JOUR minutes the round asked for before giving a book. */
  joursDemandes: number;
};

export type Message = { titre: string; texte: string };

const SEUIL = `${SEUIL_JOUR}${E}minutes ou plus`;

const arretDe = (p: Performance) =>
  p.silence >= 7 ? `Puis plus rien pendant ${pluriel(p.silence, 'jour')}. ` : '';

/** What the month was worth, said frankly to somebody who receives a book. */
const verdict = (p: Performance) => {
  const duree = p.calendrier.length;
  if (p.joursLus * 2 >= duree) {
    return `${pluriel(p.joursLus, 'jour')} à ${SEUIL}, sur${E}${duree}${E}: c’est régulier, et ce livre est mérité.`;
  }
  if (p.joursLus >= 4) {
    return `Vous savez lire longtemps. Il manque la régularité${E}: ${pluriel(p.joursLus, 'jour')} à ${SEUIL}, sur${E}${duree}. La première place s’est jouée${E}là. Ce livre est à vous${E}: lisez-en un peu chaque jour.`;
  }
  return `${arretDe(p)}Franchement, c’est peu pour un podium. Mais la règle est la règle${E}: le livre est à vous.`;
};

/** On the podium, without a book: what was missing. */
const sansLivre = (p: Performance, c: Contexte) =>
  p.joursLus < c.joursDemandes
    ? `${arretDe(p)}Pour gagner un livre, il fallait au moins ${pluriel(c.joursDemandes, 'jour')} à ${SEUIL}${E}: ${
        p.joursLus ? `vous en avez ${p.joursLus}` : 'vous n’en avez aucun'
      }.`
    : `${arretDe(p)}Franchement, c’est peu pour un podium, et trop peu pour un livre.`;

/** The reader's own words, from what they read. « Vous », and nothing that guesses a gender. */
export const messageDe = (p: Performance, c: Contexte): Message => {
  const enJours =
    p.joursOuverts === 1 ? 'en une seule journée' : `en ${pluriel(p.joursOuverts, 'jour')}`;
  const faits = `${dureeEcrite(p.minutes)} de lecture${
    p.livres ? ` et ${livresTermines(p.livres)}` : ''
  }, ${enJours}.`;

  if (c.sansLot) {
    return {
      titre: c.rang <= 3 ? placeEcrite(c.rang) : 'Merci d’avoir participé',
      texte: `${dureeEcrite(p.minutes)} de lecture et ${pluriel(p.serie, 'jour')} d’affilée à ${SEUIL}. C’est la régularité qui a fait la différence.`,
    };
  }
  if (c.gagnant) return { titre: placeEcrite(c.rang), texte: `${faits} ${verdict(p)}` };
  if (c.rang <= 3) return { titre: placeEcrite(c.rang), texte: `${faits} ${sansLivre(p, c)}` };

  const titre = c.mois ? 'Vous avez gagné' : 'Merci d’avoir participé';
  const vousAttend = 'Votre livre vous attend à la page où vous l’avez laissé.';
  if (p.joursLus >= 3) {
    const devant =
      c.plusReguliers === 0
        ? 'Personne n’a été plus régulier.'
        : c.plusReguliers <= 5
          ? `${c.plusReguliers === 1 ? 'Un seul lecteur a' : `Seuls ${c.plusReguliers}${E}lecteurs ont`} fait mieux.`
          : '';
    return {
      titre,
      texte:
        `${faits} ${pluriel(p.joursLus, 'jour')} à ${SEUIL}${E}: vous teniez le bon rythme. ${devant}${
          p.livres ? '' : ` ${vousAttend}`
        }`.replace(/\s{2,}/g, ' '),
    };
  }
  if (p.livres) {
    const rare =
      c.finisseurs * 2 <= c.participants
        ? `Sur ${c.participants}${E}lecteurs, ${c.finisseurs} seulement sont allés au bout d’un livre. Vous en faites partie.`
        : 'Aller au bout d’un livre, c’est ce qui compte.';
    if (p.joursOuverts > 1)
      return { titre, texte: `${faits} ${rare} Il ne manque que la régularité.` };
    // One day only: early in the round, then silence; or in its last days.
    const suite =
      p.silence >= 7
        ? `Ensuite, plus rien pendant ${pluriel(p.silence, 'jour')}${E}: dommage, le plus dur était fait.`
        : `Vous avez commencé dans les derniers jours du mois${E}: gardez l’élan.`;
    return { titre, texte: `${livresTermines(p.livres)} en une seule journée. ${rare} ${suite}` };
  }
  if (p.joursLus) {
    return { titre, texte: `${faits} C’était bien parti. ${vousAttend}` };
  }
  if (p.minutes >= 5) {
    return { titre, texte: `${faits} C’est un début. ${vousAttend}` };
  }
  return {
    titre,
    texte: `${dureeEcrite(p.minutes)} de lecture${E}: vous avez poussé la porte, sans vraiment entrer. Votre livre vous attend.`,
  };
};

/** The last screen: what the month teaches, and the next one. */
export const leconDe = ({
  manche,
  suivante,
  meilleur,
  tousLesJours,
}: {
  manche: Manche;
  suivante: Manche;
  /** The points of the first of the round. */
  meilleur: number;
  /** Somebody read SEUIL_JOUR minutes every single day. */
  tousLesJours: boolean;
}): Message => {
  const mois = (m: Manche) => m.titre.replace(/^Le défi lecture (de |d’)/, '');
  const points = pointsSansSauterUnJour(manche);
  const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  // The next round asks for more than this one: every reader hears it before it counts.
  const demandes = joursPourGagner(suivante);
  const regle = moisOffert(suivante)
    ? `Avec au moins ${pluriel(demandes, 'jour')} à ${SEUIL}, vous gagnez un mois de Lis et Lead Plus. Et les premiers gagnent aussi un livre.`
    : `Pour gagner un livre, il faudra au moins ${pluriel(demandes, 'jour')} à ${SEUIL}.`;
  const nouveau =
    demandes > joursPourGagner(manche)
      ? ` La règle change${E}: pas d’effort, pas de récompense. ${regle}`
      : '';
  const depart = surInscription(suivante)
    ? `${suivante.titre.replace(' lecture', '')} commence le ${enDate(suivante.debut).replace(/ .*/, '')}`
    : `${majuscule(mois(suivante))} commence`;
  const suite = `${depart}, et tout le monde repart de zéro.${nouveau}`;
  if (points > meilleur && !tousLesJours) {
    return {
      titre: `${SEUIL_JOUR}${E}minutes par jour suffisaient pour gagner`,
      texte: `Sans sauter un seul jour, cela faisait ${milliers(points)}${E}points. Personne ne l’a fait, même pas le premier. ${suite}`,
    };
  }
  return {
    titre: 'Tout le monde repart de zéro',
    texte: `${SEUIL_JOUR}${E}minutes par jour, sans sauter un seul jour, valent ${milliers(pointsSansSauterUnJour(suivante))}${E}points en ${mois(suivante)}. C’est la régularité qui fait la première place.${nouveau}`,
  };
};
