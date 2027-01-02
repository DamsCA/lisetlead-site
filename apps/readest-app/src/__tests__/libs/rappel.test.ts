import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUREE, jourFaitLe, planifier, soirInvitation, TEXTES } from '@/libs/ouiread/rappel';

// The days of the reading reminder (libs/ouiread/rappel.ts), on the clocks of
// readers in France, in Réunion and in Québec: the challenge counts its days in
// UTC, the reminder follows the phone.

const zone = (tz: string) => vi.stubEnv('TZ', tz);
const jours = (r: Array<{ at: string }>) => r.map((x) => x.at);

describe('the reading reminder: which days', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('plans a week at 19:00, starting today when it is not too late', () => {
    zone('Europe/Paris');
    const r = planifier(new Date('2026-12-23T10:00:00+01:00'), null);
    expect(r).toHaveLength(DUREE);
    expect(r[0]).toEqual({ at: '2026-12-23T19:00', ...TEXTES.reprise });
    expect(r[6]!.at).toBe('2026-12-29T19:00');
  });

  it('promises no points in the week before the challenge of January begins', () => {
    zone('Indian/Reunion');
    const r = planifier(new Date('2027-01-03T10:00:00+04:00'), null);
    expect(r[0]).toEqual({ at: '2027-01-03T19:00', ...TEXTES.sansPoints });
    expect(r.find((x) => x.at === '2027-01-07T19:00')).toMatchObject(TEXTES.sansPoints);
    expect(r.find((x) => x.at === '2027-01-08T19:00')).toMatchObject(TEXTES.depart);
  });

  it('announces the first day that counts, once, and not to someone who has read', () => {
    zone('Indian/Reunion');
    const r = planifier(new Date('2027-01-08T10:00:00+04:00'), null);
    expect(r[0]).toEqual({ at: '2027-01-08T19:00', ...TEXTES.depart });
    expect(r[1]).toMatchObject(TEXTES.reprise);
    const lu = new Date('2027-01-08T10:00:00+04:00');
    expect(planifier(lu, jourFaitLe(lu))[0]!.at).toBe('2027-01-09T19:00');
    // February begins on its first day, with no week to sign up: nothing special.
    const fevrier = planifier(new Date('2027-01-31T20:00:00+04:00'), null);
    expect(fevrier[0]).toEqual({ at: '2027-02-01T19:00', ...TEXTES.reprise });
  });

  it('invites on one evening before the challenge begins, even on a day already read', () => {
    zone('Indian/Reunion');
    const lu = new Date('2027-01-02T10:00:00+04:00');
    expect(soirInvitation(lu)).toBe('2027-01-02');
    expect(soirInvitation(lu, ['2027-01-02'])).toBe('2027-01-03');
    const r = planifier(lu, jourFaitLe(lu), '2027-01-02');
    expect(r.filter((x) => x.title === TEXTES.invitation.title)).toEqual([
      { at: '2027-01-02T19:00', ...TEXTES.invitation },
    ]);
  });

  it('has no evening left for the invitation once the challenge has begun', () => {
    zone('Indian/Reunion');
    expect(soirInvitation(new Date('2027-01-07T10:00:00+04:00'))).toBe('2027-01-07');
    expect(soirInvitation(new Date('2027-01-07T19:30:00+04:00'))).toBeNull();
    expect(soirInvitation(new Date('2027-01-20T10:00:00+04:00'))).toBeNull();
    expect(soirInvitation(new Date('2026-12-28T10:00:00+04:00'))).toBeNull();
  });

  it('starts tomorrow once 19:00 has passed', () => {
    zone('Europe/Paris');
    expect(planifier(new Date('2026-12-23T19:00:00+01:00'), null)[0]!.at).toBe('2026-12-24T19:00');
    expect(planifier(new Date('2026-12-23T18:59:00+01:00'), null)[0]!.at).toBe('2026-12-23T19:00');
  });

  it('leaves out a day already read, and speaks of the series the next day', () => {
    zone('Europe/Paris');
    const lu = new Date('2026-12-23T12:00:00+01:00');
    const r = planifier(lu, jourFaitLe(lu));
    expect(r[0]).toEqual({ at: '2026-12-24T19:00', ...TEXTES.serie });
    // Nothing read since: no series left to speak of.
    expect(r[1]).toEqual({ at: '2026-12-25T19:00', ...TEXTES.reprise });
  });

  it('speaks of the series the morning after, not two days later', () => {
    zone('Europe/Paris');
    const fait = jourFaitLe(new Date('2026-12-22T21:00:00+01:00'));
    expect(planifier(new Date('2026-12-23T09:00:00+01:00'), fait)[0]).toEqual({
      at: '2026-12-23T19:00',
      ...TEXTES.serie,
    });
    expect(planifier(new Date('2026-12-24T09:00:00+01:00'), fait)[0]).toEqual({
      at: '2026-12-24T19:00',
      ...TEXTES.reprise,
    });
  });

  it('keeps 19:00 when the clocks change', () => {
    zone('Europe/Paris');
    const r = planifier(new Date('2027-03-26T10:00:00+01:00'), null);
    expect(jours(r).every((at) => at.endsWith('T19:00'))).toBe(true);
    expect(new Set(jours(r)).size).toBe(DUREE);
  });

  it('Réunion: minutes read after midnight belong to the challenge’s day before', () => {
    zone('Indian/Reunion');
    // 01:00 on the 24th, still the 23rd for the challenge: the 24th is to be done.
    const fait = jourFaitLe(new Date('2026-12-24T01:00:00+04:00'));
    expect(fait).toEqual({ ici: '2026-12-24', defi: '2026-12-23' });
    expect(planifier(new Date('2026-12-24T09:00:00+04:00'), fait)[0]).toEqual({
      at: '2026-12-24T19:00',
      ...TEXTES.serie,
    });
  });

  it('Québec: 19:00 is already the challenge’s next day in winter', () => {
    zone('America/Toronto');
    // Read in the morning: left alone that evening all the same.
    const matin = new Date('2026-12-23T10:00:00-05:00');
    expect(planifier(matin, jourFaitLe(matin))[0]!.at).toBe('2026-12-24T19:00');
    // Read at 20:00, for the challenge’s next day: reminded the evening after,
    // while the series can still go on.
    const soir = jourFaitLe(new Date('2026-12-23T20:00:00-05:00'));
    expect(soir).toEqual({ ici: '2026-12-23', defi: '2026-12-24' });
    expect(planifier(new Date('2026-12-24T09:00:00-05:00'), soir)[0]).toEqual({
      at: '2026-12-24T19:00',
      ...TEXTES.serie,
    });
  });
});

describe('the reading reminder: the owner’s words', () => {
  it('has not changed', () => {
    expect(TEXTES).toEqual({
      serie: {
        title: 'C’est l’heure de lire 📖',
        body: '15 minutes aujourd’hui, et votre série continue.',
      },
      reprise: {
        title: 'Votre livre vous attend 📖',
        body: '15 minutes de lecture aujourd’hui, et vous gagnez 20 points de plus au défi.',
      },
      sansPoints: {
        title: 'Votre livre vous attend 📖',
        body: '15 minutes de lecture aujourd’hui.',
      },
      invitation: {
        title: 'Gagnez 1 mois de Lis et Lead Plus 🎁',
        body: 'Les inscriptions au défi sont ouvertes. Touchez pour vous inscrire.',
      },
      depart: {
        title: 'Le défi commence aujourd’hui 📖',
        body: '15 minutes de lecture, et votre premier jour compte.',
      },
    });
  });
});
