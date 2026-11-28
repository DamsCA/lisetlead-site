import { describe, expect, it } from 'vitest';
import { compter, mancheDu, serie } from '@/libs/ouiread/defi';

describe('reading challenge', () => {
  it('runs the first round from launch to 31 December, then one per month', () => {
    expect(mancheDu('2026-11-28')).toMatchObject({
      id: '2026-12',
      debut: '2026-11-28',
      fin: '2026-12-31',
    });
    expect(mancheDu('2026-12-31').id).toBe('2026-12');
    expect(mancheDu('2027-01-01')).toMatchObject({
      id: '2027-01',
      titre: 'Le défi lecture de janvier',
      debut: '2027-01-01',
      fin: '2027-01-31',
    });
    expect(mancheDu('2027-02-10').fin).toBe('2027-02-28');
    expect(mancheDu('2027-04-03').titre).toBe('Le défi lecture d’avril');
  });

  it('counts minutes up to the daily cap, the day bonus and finished books', () => {
    expect(
      compter([
        { jour: '2026-11-28', minutes: 10, livres: 0 },
        { jour: '2026-11-29', minutes: 200, livres: 5 },
      ]),
    ).toEqual({ points: 10 + 120 + 20 + 3 * 50, minutes: 130, joursLus: 1, livres: 3 });
  });

  it('counts days in a row up to today or yesterday', () => {
    const jours = [
      { jour: '2026-11-28', minutes: 20, livres: 0 },
      { jour: '2026-11-29', minutes: 15, livres: 0 },
      { jour: '2026-11-30', minutes: 5, livres: 0 },
    ];
    expect(serie(jours, '2026-11-30')).toBe(2);
    expect(serie(jours, '2026-12-01')).toBe(0);
  });
});
