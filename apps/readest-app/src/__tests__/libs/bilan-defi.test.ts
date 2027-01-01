import { describe, expect, it } from 'vitest';
import {
  type Contexte,
  dureeEcrite,
  gagnants,
  joursDe,
  leconDe,
  messageDe,
  performance,
  pointsSansSauterUnJour,
} from '@/libs/ouiread/bilanDefi';
import { debutDeManche, mancheDu, REGLEMENT } from '@/libs/ouiread/defi';

// The words of the end of a round (owner's ask, 31 Dec 2026: « les messages de
// félicitations, c'est par rapport à leur performance… il faut être honnête »).

const manche = mancheDu('2026-12-31');
const jours = joursDe(manche);
const lu = (...j: Array<[number, number, number?]>) =>
  performance(
    manche,
    j.map(([jour, minutes, livres = 0]) => ({ jour: jours[jour]!, minutes, livres })),
  );
const contexte = (plus: Partial<Contexte> = {}): Contexte => ({
  rang: 30,
  gagnant: false,
  sansLot: false,
  participants: 97,
  finisseurs: 34,
  plusReguliers: 40,
  joursDemandes: 0,
  ...plus,
});
const dit = (...a: Parameters<typeof messageDe>) => {
  const { titre, texte } = messageDe(...a);
  return `${titre}. ${texte}`.replace(/\u00a0/g, ' ');
};

describe('what a reader did in the round', () => {
  it('counts the days in a row, the silence and each day of the calendar', () => {
    const p = lu([3, 20], [4, 15], [5, 14], [6, 40], [7, 16], [8, 300, 1]);
    expect(jours).toHaveLength(34);
    expect(p).toMatchObject({ joursLus: 5, joursOuverts: 6, serie: 3, silence: 25, livres: 1 });
    expect(p.calendrier.slice(2, 10)).toEqual([0, 20, 15, 14, 40, 16, 120, 0]);
  });

  it('knows what 15 minutes every day are worth', () => {
    expect(pointsSansSauterUnJour(manche)).toBe(34 * 35);
    expect(pointsSansSauterUnJour(mancheDu('2027-01-01'))).toBe(24 * 35);
    expect(pointsSansSauterUnJour(mancheDu('2027-03-01'))).toBe(31 * 35);
  });
});

describe('who receives a book', () => {
  const l = (...joursLus: number[]) =>
    ['lui', 'a', 'b', 'c', 'd'].map((id, i) => ({ id, joursLus: joursLus[i] ?? 0 }));
  const lui = (id: string) => id === 'lui';

  it('gives one to the second and the third when the first takes none', () => {
    expect(gagnants(manche, l(), lui).map((g) => g.id)).toEqual(['a', 'b']);
    expect(gagnants(manche, l(), () => false).map((g) => g.id)).toEqual(['lui', 'a', 'b']);
    expect(gagnants(manche, l().reverse(), lui).map((g) => g.id)).toEqual(['d', 'c', 'b']);
  });

  it('asks for ten days of reading from January on, and gives nothing without them', () => {
    const janvier = mancheDu('2027-01-31');
    expect(gagnants(janvier, l(21, 12, 9, 10, 2), lui).map((g) => g.id)).toEqual(['a', 'c']);
    expect(gagnants(janvier, l(21, 12, 11, 10), lui).map((g) => g.id)).toEqual(['a', 'b']);
    expect(gagnants(janvier, l(3, 12, 11, 10), lui).map((g) => g.id)).toEqual(['a', 'b', 'c']);
    expect(gagnants(janvier, l(21, 6, 2, 1, 2), lui)).toEqual([]);
    expect(gagnants(manche, l(21, 6, 2, 1, 2), lui)).toHaveLength(2);
  });

  it('says so in the rules: a book refused goes to nobody else', () => {
    expect(JSON.stringify(REGLEMENT)).toContain(
      'Un livre refusé n’est pas reporté sur un autre lecteur.',
    );
  });
});

describe('the words', () => {
  it('keeps the same words for every first place', () => {
    const p = lu(...jours.slice(0, 21).map((_, i): [number, number, number] => [i, 30, 0]));
    expect(messageDe(p, contexte({ rang: 1, sansLot: true })).titre).toBe('Première place');
    for (const c of [contexte({ rang: 1, sansLot: true }), contexte({ rang: 9, sansLot: true })]) {
      expect(dit(p, c)).not.toMatch(/concours|organisat|livre/i);
    }
    expect(JSON.stringify(REGLEMENT)).not.toMatch(/parmi eux|sa place ne donne/);
  });

  it('praises a regular winner, and tells the others what was missing', () => {
    const regulier = lu(...jours.slice(0, 20).map((_, i): [number, number] => [i, 20]));
    expect(dit(regulier, contexte({ rang: 2, gagnant: true }))).toContain(
      '20 jours à 15 minutes ou plus, sur 34 : c’est régulier, et ce livre est mérité.',
    );
    const long = lu([1, 90], [2, 80], [9, 60], [10, 60], [20, 60], [31, 54, 3]);
    const deuxieme = dit(long, contexte({ rang: 2, gagnant: true }));
    expect(deuxieme).toContain(
      'Deuxième place. 6 h 44 de lecture et 3 livres terminés, en 6 jours.',
    );
    expect(deuxieme).toContain('Il manque la régularité : 6 jours à 15 minutes ou plus, sur 34.');
  });

  it('is frank with a winner who read two days', () => {
    const peu = lu([4, 50, 1], [5, 43, 1], [6, 1]);
    const troisieme = dit(peu, contexte({ rang: 3, gagnant: true }));
    expect(troisieme).toContain('Puis plus rien pendant 27 jours. Franchement, c’est peu');
    expect(troisieme).toContain('la règle est la règle : le livre est à vous.');
    expect(troisieme).not.toMatch(/bravo|félicitations/i);
  });

  it('says what was missing to a reader of the podium who receives nothing', () => {
    const peu = lu([4, 50, 1], [5, 43, 1], [6, 1]);
    const dix = dit(peu, contexte({ rang: 3, joursDemandes: 10 }));
    expect(dix).toContain('Troisième place. 1 h 34 de lecture et 2 livres terminés, en 3 jours.');
    expect(dix).toContain(
      'Pour gagner un livre, il fallait au moins 10 jours à 15 minutes ou plus : vous en avez 2.',
    );
    expect(dit(lu([4, 14]), contexte({ rang: 2, joursDemandes: 10 }))).toContain(
      'vous n’en avez aucun.',
    );
    expect(dit(peu, contexte({ rang: 3 }))).toContain('trop peu pour un livre.');
  });

  it('thanks everybody else with their own figures', () => {
    const merci = (p: ReturnType<typeof lu>, plus?: Partial<Contexte>) => dit(p, contexte(plus));
    expect(merci(lu([1, 4]))).toBe(
      'Merci d’avoir participé. 4 minutes de lecture : vous avez poussé la porte, sans vraiment entrer. Votre livre vous attend.',
    );
    expect(merci(lu([1, 50]))).toContain('50 minutes de lecture, en une seule journée.');
    expect(merci(lu([1, 20], [2, 21], [3, 20]), { plusReguliers: 2 })).toContain(
      '3 jours à 15 minutes ou plus : vous teniez le bon rythme. Seuls 2 lecteurs ont fait mieux.',
    );
    expect(merci(lu([1, 24, 1]))).toContain('Ensuite, plus rien pendant 32 jours');
    expect(merci(lu([32, 24, 1]))).toContain('Vous avez commencé dans les derniers jours du mois');
  });

  it('never guesses a gender, never leaves a hole in a sentence', () => {
    for (let n = 1; n <= 34; n++) {
      for (const [min, livres] of [
        [3, 0],
        [9, 0],
        [15, 0],
        [22, 1],
        [120, 2],
      ] as const) {
        const p = lu(
          ...jours.slice(0, n).map((_, i): [number, number, number] => [i, min, livres]),
        );
        for (const c of [
          contexte(),
          contexte({ rang: 1, sansLot: true }),
          contexte({ rang: 2, gagnant: true }),
          contexte({ rang: 4, gagnant: true }),
          contexte({ rang: 3 }),
          contexte({ rang: 3, joursDemandes: 10 }),
        ]) {
          const m = messageDe(p, c);
          const texte = `${m.titre} ${m.texte}`;
          expect(texte).not.toMatch(/undefined|NaN|\$\{| {2}|vous (êtes|étiez|serez) /i);
          expect(texte).not.toMatch(/\b1\u00a0(jours|livres|minutes)\b/);
        }
      }
    }
  });

  it('ends on what would have won, or on the next month when somebody did it', () => {
    const suivante = mancheDu('2027-01-01');
    const lecon = (meilleur: number, tousLesJours = false) => {
      const { titre, texte } = leconDe({ manche, suivante, meilleur, tousLesJours });
      return `${titre}. ${texte}`.replace(/\u00a0/g, ' ');
    };
    expect(lecon(1106)).toContain('15 minutes par jour suffisaient pour gagner.');
    expect(lecon(1106)).toContain('cela faisait 1 190 points. Personne ne l’a fait');
    expect(lecon(1106)).toContain(
      'Le défi de janvier commence le 8, et tout le monde repart de zéro.',
    );
    expect(lecon(1300)).toContain('valent 840 points en janvier');
    expect(lecon(1300)).not.toContain('Personne');
    // The first round had no condition: the next one's is told, once.
    for (const points of [1106, 1300]) {
      expect(lecon(points)).toContain(
        'La règle change : pas d’effort, pas de récompense. Avec au moins 10 jours à 15 minutes ou plus, vous gagnez un mois de Lis et Lead Plus. Et les premiers gagnent aussi un livre.',
      );
    }
    const fevrier = leconDe({
      manche: suivante,
      suivante: mancheDu('2027-02-01'),
      meilleur: 900,
      tousLesJours: false,
    });
    expect(fevrier.texte).not.toContain('La règle change');
  });

  it('writes a time as we say it', () => {
    expect([1, 45, 60, 65, 404].map(dureeEcrite).map((d) => d.replace(/\u00a0/g, ' '))).toEqual([
      '1 minute',
      '45 minutes',
      '1 h',
      '1 h 05',
      '6 h 44',
    ]);
  });
});

it('keeps the results at the top of the library for the first week', () => {
  expect(['2027-01-01', '2027-01-07', '2027-01-08', '2026-12-31'].map(debutDeManche)).toEqual([
    true,
    true,
    false,
    false,
  ]);
});
