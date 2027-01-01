import { afterEach, describe, expect, it, vi } from 'vitest';
import { DUREE, jourFaitLe, planifier, TEXTES } from '@/libs/ouiread/rappel';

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
    expect(r.find((x) => x.at === '2027-01-08T19:00')).toMatchObject(TEXTES.reprise);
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
    });
  });
});
