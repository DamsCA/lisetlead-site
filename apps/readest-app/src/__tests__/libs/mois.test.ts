import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOIS, NB_SEANCES, seance } from '@/libs/ouiread/mois/mois';
import {
  actionADemander,
  avecCopie,
  enCopie,
  type EtatMois,
  etatVide,
  prochaine,
  repondre,
  serie,
  terminer,
} from '@/libs/ouiread/mois/progression';
import { planifierMois, TEXTES } from '@/libs/ouiread/mois/rappels';
import {
  type Bloc,
  blocsDe,
  debutsPhrases,
  dire,
  enPhrases,
  enUnites,
  memeDecoupe,
  phraseA,
  TITRE_ACTION,
  unitesSeance,
} from '@/libs/ouiread/mois/texte';
import { DUREE } from '@/libs/ouiread/rappel';

// The guided month (libs/ouiread/mois): the month's file, the cut the recordings
// are found by, where a reader is, and the reminders, on the phone's own clock.

const rang = ([c, b]: readonly [number, number]) =>
  MOIS.blocs.slice(0, c - 1).reduce((n, x) => n + x, 0) + b;

describe('the month’s file', () => {
  it('reads the whole book once, in order, without a hole', () => {
    expect(NB_SEANCES).toBe(30);
    let attendu = 0;
    MOIS.seances.forEach((s, i) => {
      expect(s.jour).toBe(i + 1);
      expect(rang(s.de)).toBe(attendu);
      expect(rang(s.a)).toBeGreaterThan(rang(s.de));
      expect(s.a[1]).toBeLessThan(MOIS.blocs[s.a[0] - 1]!);
      attendu = rang(s.a) + 1;
    });
    expect(attendu).toBe(MOIS.blocs.reduce((n, x) => n + x, 0));
  });

  it('says what it promises: less than ten minutes, a title, a line and an action each', () => {
    for (const s of MOIS.seances) {
      expect(s.minutes).toBeGreaterThanOrEqual(5);
      expect(s.minutes).toBeLessThan(10);
      for (const t of [s.titre, s.accroche, s.action]) {
        expect(t.length).toBeGreaterThan(10);
        expect(t).not.toMatch(/['"]|\s{2}|—/);
      }
      expect(s.action).toMatch(/[.»]$/);
      // A title fits under « Séance 12 : » in a notification.
      expect(s.titre.length).toBeLessThan(45);
    }
    expect(new Set(MOIS.seances.map((s) => s.titre)).size).toBe(30);
    expect(new Set(MOIS.seances.map((s) => s.action)).size).toBe(30);
  });

  it('leaves out passages of the session itself only', () => {
    for (const s of MOIS.seances) {
      for (const p of s.sans ?? []) {
        expect(rang(p)).toBeGreaterThanOrEqual(rang(s.de));
        expect(rang(p)).toBeLessThanOrEqual(rang(s.a));
      }
    }
  });
});

const p = (texte: string): Bloc => ({ titre: false, texte });
const h = (texte: string): Bloc => ({ titre: true, texte });
const long = (n: number) => `${'Un mot après l’autre'.repeat(Math.ceil(n / 20)).slice(0, n - 1)}.`;

describe('the cut', () => {
  it('gives the paragraph back when its sentences are joined', () => {
    const t =
      'M. Dupont a dit : « Je veux ! » Puis il est parti. Où ça ? Chez J. P. Morgan… Voilà, etc. Fin.';
    expect(enPhrases(t).join(' ')).toBe(t);
    expect(enPhrases(t)).toEqual([
      'M. Dupont a dit : « Je veux ! »',
      'Puis il est parti.',
      'Où ça ?',
      'Chez J. P. Morgan…',
      'Voilà, etc.',
      'Fin.',
    ]);
  });

  it('says a lesson’s number, and stops after a heading', () => {
    expect(dire('Leçon IX. L’habitude', true)).toBe('Leçon 9. L’habitude.');
    expect(dire('Leçon XIV', true)).toBe('Leçon 14.');
    expect(dire('la leçon vive', false)).toBe('la leçon vive');
    expect(dire('Un mot — un autre', false)).toBe('Un mot, un autre');
  });

  it('never cuts inside a sentence, nor leaves a heading alone', () => {
    const blocs = [h('Leçon 1'), p(long(200)), p(long(400)), h('Suite'), p(`${long(700)} Oui.`)];
    const unites = enUnites(blocs);
    expect(unites.flatMap((u) => u.phrases.map((x) => x.texte))).toEqual(
      blocs.flatMap((b) => enPhrases(b.texte)),
    );
    for (const u of unites) expect(u.phrases.every((x) => x.titre)).toBe(false);
    expect(unites.find((u) => u.dit.startsWith('Suite.\n'))).toBeTruthy();
  });

  it('ends a session with its action', () => {
    const s = seance(1)!;
    const derniere = unitesSeance([p(long(500))], s).at(-1)!;
    expect(derniere.dit).toBe(`${TITRE_ACTION}.\n${dire(s.action)}`);
  });

  it('refuses a book cut differently, and leaves out the passages of the list', () => {
    const livre = MOIS.blocs.map((n, c) => Array.from({ length: n }, (_, b) => p(`${c + 1}.${b}`)));
    expect(memeDecoupe(livre, MOIS)).toBe(true);
    expect(memeDecoupe(livre.slice(1), MOIS)).toBe(false);
    const avec = MOIS.seances.find((s) => s.sans?.length)!;
    const lus = blocsDe(livre, avec).map((b) => b.texte);
    expect(lus[0]).toBe(avec.de.join('.'));
    expect(lus.at(-1)).toBe(avec.a.join('.'));
    for (const x of avec.sans!) expect(lus).not.toContain(x.join('.'));
  });

  it('lights the sentence being read', () => {
    const [u] = enUnites([p('Un deux trois. Quatre cinq six sept.')]);
    const mots: Array<[number, number]> = [
      [2, 0.1],
      [4, 0.4],
      [5, 0.8],
      [6, 1.6],
      [4, 2.1],
      [3, 2.5],
      [4, 2.9],
    ];
    const debuts = debutsPhrases(u!, mots, 3.4);
    expect(debuts).toEqual([0, 1.6]);
    expect([0, 1.5, 1.6, 3].map((s) => phraseA(debuts, s))).toEqual([0, 0, 1, 1]);
    // No timings: in proportion of the text.
    expect(debutsPhrases(u!, [], 10)[1]).toBeCloseTo((11 / 28) * 10, 1);
  });
});

const avec = (faits: Record<string, string>, x: Partial<EtatMois> = {}): EtatMois => ({
  ...etatVide(MOIS.id),
  faits,
  ...x,
});

describe('where a reader is', () => {
  it('goes on to the first session not heard, and ends with the book', () => {
    expect(prochaine(avec({}))).toBe(1);
    expect(prochaine(avec({ 1: '2026-12-23', 3: '2026-12-23' }))).toBe(2);
    const tout = Object.fromEntries(MOIS.seances.map((s) => [s.jour, '2026-12-23']));
    expect(prochaine(avec(tout))).toBeNull();
  });

  it('keeps the first day of a session heard again', () => {
    const e = terminer(avec({ 1: '2026-12-23' }), 1, '2026-12-30');
    expect(e.faits[1]).toBe('2026-12-23');
  });

  it('counts the days in a row, today not being over', () => {
    const e = avec({ 1: '2026-12-30', 2: '2026-12-31', 3: '2027-01-01' });
    expect(serie(e, '2027-01-01')).toBe(3);
    expect(serie(e, '2027-01-02')).toBe(3);
    expect(serie(e, '2027-01-03')).toBe(0);
  });

  it('asks « C’est fait ? » from the evening on, once, about the latest only', () => {
    const e = avec({ 1: '2026-12-22', 2: '2026-12-23' });
    expect(actionADemander(e, new Date(2026, 11, 23, 12))).toBeNull();
    expect(actionADemander(e, new Date(2026, 11, 23, 19))).toBe(2);
    expect(actionADemander(e, new Date(2026, 11, 24, 8))).toBe(2);
    expect(actionADemander(repondre(e, 2, false), new Date(2026, 11, 24, 8))).toBeNull();
  });

  it('comes back whole from the account’s copy, whatever the copy holds', () => {
    const e = repondre(avec({ 1: '2026-12-30', 2: '2027-01-02' }), 1, true);
    const retour = avecCopie(etatVide(MOIS.id), JSON.parse(JSON.stringify(enCopie(e))));
    expect(retour.faits).toEqual(e.faits);
    expect(retour.actions).toEqual({ 1: true });
    for (const x of [null, 'x', {}, { id: MOIS.id, d: 'hier', f: '1:0' }, { id: 'autre' }]) {
      expect(avecCopie(e, x)).toBe(e);
    }
    expect(avecCopie(e, { id: MOIS.id, d: '2026-12-30', f: '99:0,x:1,3:-2', t: '' }).faits).toEqual(
      e.faits,
    );
  });
});

describe('the month’s reminders', () => {
  afterEach(() => vi.unstubAllEnvs());
  const matin = new Date(2026, 11, 23, 9);
  const essai = { fin: new Date(2026, 11, 30, 9).toISOString(), prix: '59,99 € par an' };
  const FIN = {
    ...TEXTES.essai('30 décembre', '59,99 € par an'),
    always: true,
    until: '2026-12-30T09:00',
  };

  it('comes once a day at the hour chosen, and changes its words after the first', () => {
    const r = planifierMois(matin, avec({ 1: '2026-12-22' }, { heure: '07:30' }));
    const s = seance(2)!;
    // 07:30 is past: from tomorrow on.
    expect(r).toHaveLength(DUREE - 1);
    expect(r[0]).toEqual({ at: '2026-12-24T07:30', ...TEXTES.jour(2, s.titre, s.minutes) });
    expect(r[1]).toEqual({ at: '2026-12-25T07:30', ...TEXTES.attend(2, s.titre, s.minutes) });
    expect(new Set(r.map((x) => x.at)).size).toBe(r.length);
  });

  it('leaves today alone once the session is heard', () => {
    const r = planifierMois(matin, avec({ 1: '2026-12-23' }, { heure: '21:00' }));
    expect(r[0]!.at).toBe('2026-12-24T21:00');
  });

  it('warns two days before the trial ends, with the price, and stops at its end', () => {
    const r = planifierMois(matin, avec({ 1: '2026-12-22' }, { heure: '21:00', essai }));
    const avis = r.filter((x) => x.title.includes('essai'));
    expect(avis).toEqual([
      // Shown even to who is listening at that hour, and once the phone is on again.
      { at: '2026-12-28T21:00', ...FIN },
    ]);
    expect(r.at(-1)!.at).toBe('2026-12-29T21:00');
  });

  it('a longer trial: its warning is planned already, for the app may stay closed', () => {
    const long = { ...essai, fin: new Date(2027, 0, 22, 9).toISOString() };
    const r = planifierMois(matin, avec({ 1: '2026-12-22' }, { heure: '21:00', essai: long }));
    expect(r).toHaveLength(DUREE);
    expect(r.at(-2)!.at).toBe('2026-12-28T21:00');
    expect(r.at(-1)).toMatchObject({
      at: '2027-01-20T21:00',
      title: 'Votre essai se termine le 22 janvier',
      always: true,
      until: '2027-01-22T09:00',
    });
    const seul = planifierMois(matin, avec({ 1: '2026-12-22' }, { essai: long }));
    expect(seul.map((x) => x.at)).toEqual(['2027-01-20T10:00']);
  });

  it('planned again after its hour, comes the next day, once, unless the app said it', () => {
    const soir = new Date(2026, 11, 28, 22);
    const faits = { 1: '2026-12-22' };
    const r = planifierMois(soir, avec(faits, { heure: '21:00', essai }));
    expect(r).toEqual([{ at: '2026-12-29T21:00', ...FIN }]);
    const dit = planifierMois(
      soir,
      avec(faits, { heure: '21:00', essai: { ...essai, dit: '2026-12-28' } }),
    );
    expect(dit.map((x) => x.title)).toEqual([expect.stringMatching(/^Séance 2/)]);
  });

  it('stays true for who stopped the trial in the store, and is not planned once we know', () => {
    expect(TEXTES.essai('30 décembre', '59,99 € par an').body).toMatch(/^Si vous ne l’avez pas/);
    const arrete = { ...essai, arrete: true };
    const r = planifierMois(matin, avec({ 1: '2026-12-22' }, { heure: '21:00', essai: arrete }));
    expect(r.some((x) => x.title.includes('essai'))).toBe(false);
    expect(r.at(-1)!.at).toBe('2026-12-29T21:00');
  });

  it('gives the warning alone, at ten, to who wants no reminder', () => {
    const r = planifierMois(matin, avec({ 1: '2026-12-22' }, { essai }));
    expect(r.map((x) => x.at)).toEqual(['2026-12-28T10:00']);
  });

  it('has nothing left to say once the book is read', () => {
    const tout = Object.fromEntries(MOIS.seances.map((s) => [s.jour, '2026-12-20']));
    expect(planifierMois(matin, avec(tout, { heure: '21:00' }))).toEqual([]);
  });

  it('keeps the hour when the clocks change', () => {
    vi.stubEnv('TZ', 'Europe/Paris');
    const r = planifierMois(new Date('2027-03-26T10:00:00+01:00'), avec({}, { heure: '12:30' }));
    expect(r.every((x) => x.at.endsWith('T12:30'))).toBe(true);
    expect(new Set(r.map((x) => x.at)).size).toBe(DUREE);
  });
});
