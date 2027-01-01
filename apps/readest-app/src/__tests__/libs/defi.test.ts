import { describe, expect, it } from 'vitest';
import {
  avantLeDepart,
  compter,
  debutDeManche,
  dernierDepart,
  enDate,
  joursAvantLeDepart,
  mancheApres,
  mancheDu,
  moisOffert,
  peutGagner,
  REGLEMENT,
  serie,
  surInscription,
} from '@/libs/ouiread/defi';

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
      fin: '2027-01-31',
    });
    expect(mancheDu('2027-02-10')).toMatchObject({ debut: '2027-02-01', fin: '2027-02-28' });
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

// Owner's yes, 1 Jan 2027: a week to sign up, the start on the 8th, and a month of Plus
// for everyone who reads ten days.
describe('the round of January 2027', () => {
  const janvier = mancheDu('2027-01-01');

  it('opens on the 1st and begins on the 8th; the other months begin at once', () => {
    expect(janvier).toMatchObject({ ouverture: '2027-01-01', debut: '2027-01-08' });
    expect(mancheDu('2027-01-20')).toEqual(janvier);
    expect(
      ['2027-01-01', '2027-01-07', '2027-01-08'].map((j) => avantLeDepart(janvier, j)),
    ).toEqual([true, true, false]);
    expect(
      ['2027-01-01', '2027-01-07', '2027-01-09'].map((j) => joursAvantLeDepart(janvier, j)),
    ).toEqual([7, 1, 0]);
    expect([janvier, mancheDu('2026-12-01'), mancheDu('2027-02-01')].map(surInscription)).toEqual([
      true,
      false,
      false,
    ]);
    expect(avantLeDepart(mancheDu('2027-02-01'), '2027-02-01')).toBe(false);
    expect(mancheApres(mancheDu('2026-12-10'))).toEqual(janvier);
    expect(mancheApres(janvier).id).toBe('2027-02');
  });

  it('keeps the results of December at the top for a week, whatever the start', () => {
    expect(['2027-01-01', '2027-01-07', '2027-01-08'].map(debutDeManche)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('can be won by somebody new until the 22nd, and later by those who have begun', () => {
    expect(dernierDepart(janvier)).toBe('2027-01-22');
    expect(
      ['2027-01-01', '2027-01-08', '2027-01-22', '2027-01-23'].map((j) => peutGagner(janvier, j)),
    ).toEqual([true, true, true, false]);
    const le29 = (joursLus: number, luAujourdhui = false) =>
      peutGagner(janvier, '2027-01-29', { joursLus, luAujourdhui });
    // Three days left with the 29th itself, two once it has been read.
    expect(le29(7)).toBe(true);
    expect(le29(6)).toBe(false);
    expect(le29(8, true)).toBe(true);
    expect(le29(7, true)).toBe(false);
    expect(le29(10, true)).toBe(true);
  });

  it('is the only one that offers a month of Plus', () => {
    expect(['2026-12-10', '2027-01-10', '2027-02-10'].map((j) => moisOffert(mancheDu(j)))).toEqual([
      false,
      true,
      false,
    ]);
  });

  it('is in the rules, in the words the owner said yes to', () => {
    const texte = JSON.stringify(REGLEMENT);
    expect(texte).toContain('Le défi de janvier 2027 se déroule du 8 au 31 janvier 2027.');
    expect(texte).toContain(
      'Lisez ou écoutez au moins 15 minutes par jour pendant au moins 10 jours du mois : vous gagnez un mois d’abonnement Lis et Lead Plus, sans carte bancaire et sans reconduction. Vous recevez votre mois le 1er février. Parmi vous, les 3 premiers du classement gagnent aussi un livre.',
    );
  });

  it('writes a date as we say it', () => {
    expect(['2027-01-08', '2027-02-01', '2027-08-31'].map(enDate)).toEqual([
      '8 janvier',
      '1er février',
      '31 août',
    ]);
  });
});
