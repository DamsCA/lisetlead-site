/**
 * The Lis et Lead reading challenge (owner's ask, 28 Nov 2026: « mettre vraiment
 * bien en place le côté gamification, développement personnel… commencer la
 * compétition au plus vite »). Readers earn points by reading and listening; each
 * round, the first three win a book from Kevin Trudeau's recommended list.
 *
 * Points are counted by the server in public.usage_stats (one row per reader,
 * type and UTC day), so nothing new is needed in the database:
 *   defi_minutes  minutes of active reading or listening (api/defi/minute)
 *   defi_livres   books finished, their fingerprints in metadata (api/defi/livre)
 */

export const TYPE_MINUTES = 'defi_minutes';
export const TYPE_LIVRES = 'defi_livres';

export const MINUTES_MAX_PAR_JOUR = 120;
export const SEUIL_JOUR = 15;
export const BONUS_JOUR = 20;
export const BONUS_LIVRE = 50;
export const LIVRES_MAX_PAR_JOUR = 3;
export const GAGNANTS = 3;

export type Manche = { id: string; titre: string; debut: string; fin: string };

const MOIS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
];

/** The round a UTC day belongs to: the first one runs from launch to 31 Dec 2026, then one per month. */
export const mancheDu = (jour: string): Manche => {
  if (jour <= '2026-12-31') {
    return {
      id: '2026-12',
      titre: 'Le défi lecture de décembre',
      debut: '2026-11-28',
      fin: '2026-12-31',
    };
  }
  const [a, m] = jour.split('-').map(Number) as [number, number];
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, '0');
  const article = /^[ao]/.test(MOIS[m - 1]!) ? 'd’' : 'de ';
  return {
    id: `${a}-${mm}`,
    titre: `Le défi lecture ${article}${MOIS[m - 1]}`,
    debut: `${a}-${mm}-01`,
    fin: `${a}-${mm}-${String(dernier).padStart(2, '0')}`,
  };
};

export const aujourdhui = () => new Date().toISOString().slice(0, 10);

/** How long the results of a round stay at the top of the library, in days. */
const JOURS_EN_TETE = 7;
/** The first days of a round: the results of the last one are at the top of the library. */
export const debutDeManche = (jour: string) =>
  Date.parse(jour) - Date.parse(mancheDu(jour).debut) < JOURS_EN_TETE * 86_400_000;

export type Jour = { jour: string; minutes: number; livres: number };

/** Points of one reader over a round, from their days. */
export const compter = (jours: Jour[]) => {
  let points = 0;
  let minutes = 0;
  let joursLus = 0;
  let livres = 0;
  for (const j of jours) {
    const m = Math.min(j.minutes, MINUTES_MAX_PAR_JOUR);
    minutes += m;
    points += m;
    if (m >= SEUIL_JOUR) {
      joursLus += 1;
      points += BONUS_JOUR;
    }
    const l = Math.min(j.livres, LIVRES_MAX_PAR_JOUR);
    livres += l;
    points += l * BONUS_LIVRE;
  }
  return { points, minutes, joursLus, livres };
};

/** Days in a row, up to today (or yesterday), with at least SEUIL_JOUR minutes. */
export const serie = (jours: Jour[], aujourdhuiUtc: string) => {
  const lus = new Set(jours.filter((j) => j.minutes >= SEUIL_JOUR).map((j) => j.jour));
  let j = lus.has(aujourdhuiUtc) ? aujourdhuiUtc : veille(aujourdhuiUtc);
  let n = 0;
  while (lus.has(j)) {
    n += 1;
    j = veille(j);
  }
  return n;
};

const veille = (jour: string) =>
  new Date(Date.parse(`${jour}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Whether a streak, from the days of a round alone, may have begun before its
 * first day: every day read since then, or a round that begins today. */
export const serieDepuis = (jours: Jour[], aujourdhuiUtc: string, debut: string) => {
  const n = serie(jours, aujourdhuiUtc);
  if (n === 0) return veille(aujourdhuiUtc) < debut;
  const luAujourdhui = jours.some((j) => j.jour === aujourdhuiUtc && j.minutes >= SEUIL_JOUR);
  let premier = luAujourdhui ? aujourdhuiUtc : veille(aujourdhuiUtc);
  for (let i = 1; i < n; i++) premier = veille(premier);
  return premier <= debut;
};

/** The last seven days, today last, and whether each one was read enough. */
export const semaine = (jours: Jour[], aujourdhuiUtc: string) => {
  const minutes = new Map(jours.map((j) => [j.jour, j.minutes]));
  const sept: Array<{ jour: string; lu: boolean }> = [];
  for (let jour = aujourdhuiUtc; sept.length < 7; jour = veille(jour)) {
    sept.unshift({ jour, lu: (minutes.get(jour) ?? 0) >= SEUIL_JOUR });
  }
  return sept;
};

/** Books from Kevin Trudeau's recommended list (Your Wish Is Your Command, « Book Recommendations »). */
export const LIVRES_DE_KEVIN = [
  'Think and Grow Rich (Napoleon Hill)',
  'How to Win Friends and Influence People (Dale Carnegie)',
  'The Magic of Thinking Big (David J. Schwartz)',
  'Psycho-Cybernetics (Maxwell Maltz)',
  'The Magic of Believing (Claude M. Bristol)',
  'The Power of the Subconscious Mind (Joseph Murphy)',
  'The Greatest Salesman in the World (Og Mandino)',
  'The 7 Habits of Highly Effective People (Stephen R. Covey)',
  'The Alchemist (Paulo Coelho)',
  'The Richest Man in Babylon (George S. Clason)',
  'The Obstacle Is the Way (Ryan Holiday)',
  'See You at the Top (Zig Ziglar)',
];

/** Days of SEUIL_JOUR minutes a reader needs in a round to win a book, from January
 * 2027 on (owner's word, 31 Dec 2026: « pas d'effort, pas de récompense »). The first
 * round had promised its books without that condition, and a round keeps its rules. */
export const JOURS_POUR_GAGNER = 10;
export const joursPourGagner = (manche: Pick<Manche, 'id'>) =>
  manche.id > '2026-12' ? JOURS_POUR_GAGNER : 0;

/** The rules, shown on lisetlead.com/defi/reglement and in the app. */
export const REGLEMENT: Array<[string, string[]]> = [
  [
    'Organisateur',
    [
      'Le défi lecture est organisé par l’éditeur de Lis et Lead, dont l’identité et l’adresse figurent dans les mentions légales (lisetlead.com/mentions-legales).',
    ],
  ],
  [
    'Durée',
    [
      'Le premier défi se déroule du 28 novembre 2026 au 31 décembre 2026. Ensuite, un nouveau défi commence le premier jour de chaque mois et se termine le dernier jour du mois. Les jours sont comptés en temps universel (UTC).',
    ],
  ],
  [
    'Participation',
    [
      'La participation est gratuite et sans obligation d’achat. Il suffit d’un compte Lis et Lead, gratuit. La lecture et l’écoute comptent de la même façon pour tous les lecteurs, abonnés ou non, avec la voix gratuite comme avec les voix Plus.',
      'Un seul compte par personne. Les mineurs participent avec l’accord de leurs parents. L’organisateur et ses proches ne concourent pas.',
    ],
  ],
  [
    'Points',
    [
      `1 point par minute de lecture ou d’écoute, quand le livre est vraiment lu ou écouté (${MINUTES_MAX_PAR_JOUR} points par jour au plus).`,
      `${BONUS_JOUR} points de plus chaque jour où vous lisez au moins ${SEUIL_JOUR} minutes.`,
      `${BONUS_LIVRE} points par livre terminé (${LIVRES_MAX_PAR_JOUR} par jour au plus ; un même livre ne compte qu’une fois par défi).`,
      'Le classement est mis à jour en continu dans l’appli et sur lisetlead.com/defi.',
    ],
  ],
  [
    'Lots',
    [
      `Les ${GAGNANTS} premiers du classement reçoivent chacun un livre de la liste de lecture conseillée par Kevin Trudeau dans Your Wish Is Your Command, au choix du gagnant, dans son édition française quand elle existe, en e-book (version numérique), d’une valeur de 30 € au plus. L’organisateur achète le livre au format EPUB sans verrou et le dépose dans la bibliothèque Lis et Lead du gagnant, qui le lit et l’écoute dans Lis et Lead. Seuls les titres vendus en EPUB sans verrou peuvent être choisis. Les lots ne sont pas échangeables contre de l’argent ni contre une carte cadeau.`,
      `À partir du défi de janvier 2027, il faut aussi avoir lu ou écouté au moins ${SEUIL_JOUR} minutes par jour pendant au moins ${JOURS_POUR_GAGNER} jours du mois. Les livres vont aux ${GAGNANTS} premiers du classement qui remplissent cette condition. S’ils sont moins de ${GAGNANTS}, les livres restants ne sont pas attribués. Si l’organisateur est parmi eux, sa place ne donne pas de livre.`,
      `Exemples de livres de cette liste : ${LIVRES_DE_KEVIN.join(' ; ')}.`,
    ],
  ],
  [
    'Gagnants',
    [
      'Les gagnants sont annoncés dans les 7 jours qui suivent la fin du défi, avec leur pseudo, dans l’appli, sur le site et sur nos réseaux. Ils sont contactés par e-mail, à l’adresse de leur compte, et ont 30 jours pour répondre ; sans réponse, le lot passe au lecteur suivant du classement.',
      'En cas d’égalité, le lecteur qui compte le plus de jours de lecture l’emporte ; s’ils sont encore à égalité, un tirage au sort les départage.',
    ],
  ],
  [
    'Contrôle',
    [
      'Les points des premiers sont vérifiés avant la remise des lots. Une lecture automatisée, plusieurs comptes pour une même personne ou toute autre triche entraînent l’exclusion du défi.',
    ],
  ],
  [
    'Données',
    [
      'Dans le classement apparaissent votre pseudo, votre photo de profil si vous en avez mis une, vos points et vos chiffres de lecture : minutes, jours de lecture, jours d’affilée et nombre de livres terminés. Sans pseudo, vous apparaissez comme « Lecteur anonyme ». Rien d’autre n’est publié : ni votre nom, ni votre adresse e-mail, ni les titres de vos livres.',
    ],
  ],
  [
    'Apple et Google',
    [
      'Apple et Google ne sont ni organisateurs, ni sponsors de ce défi, et n’y sont associés d’aucune manière.',
    ],
  ],
  [
    'Modifications',
    [
      'Le règlement peut évoluer d’un défi à l’autre. Il est consultable à tout moment, gratuitement, dans l’appli et sur lisetlead.com/defi/reglement.',
    ],
  ],
];
