import { describe, expect, it } from 'vitest';
import { deviseDuPays, zoneDuPays, zoneDuPrix } from '@/libs/payment/stripe/zones';
import { formatPrix, moinsDeParJour } from '@/utils/prix';

// Plus in Africa (owner's choice, 29 Nov 2026): 1 990 F CFA / 16 900 F CFA where
// the CFA franc is used, 2,99 € / 25,99 € in the rest of Africa.

const espaces = (t: string) => t.replace(/[  ]/g, ' ');

describe('zones', () => {
  it('puts the African states in the Africa zone, the rest of the world outside', () => {
    expect(zoneDuPays('CI')).toBe('afrique');
    expect(zoneDuPays('sn')).toBe('afrique');
    expect(zoneDuPays('CD')).toBe('afrique');
    expect(zoneDuPays('MA')).toBe('afrique');
    expect(zoneDuPays('FR')).toBe('monde');
    expect(zoneDuPays('US')).toBe('monde');
    expect(zoneDuPays(null)).toBe('monde');
  });

  it('keeps Réunion and Mayotte at the French price', () => {
    expect(zoneDuPays('RE')).toBe('monde');
    expect(zoneDuPays('YT')).toBe('monde');
  });

  it('charges in CFA francs where they are used', () => {
    expect(deviseDuPays('CI')).toBe('xof');
    expect(deviseDuPays('BF')).toBe('xof');
    expect(deviseDuPays('CM')).toBe('xaf');
    expect(deviseDuPays('GA')).toBe('xaf');
    expect(deviseDuPays('CD')).toBeNull();
    expect(deviseDuPays('FR')).toBeNull();
  });

  it('recognises an Africa price by its description or lookup key', () => {
    expect(zoneDuPrix({ nickname: 'Plus Afrique mensuel' })).toBe('afrique');
    expect(zoneDuPrix({ nickname: null, lookup_key: 'afrique_annuel' })).toBe('afrique');
    expect(zoneDuPrix({ nickname: null, lookup_key: null })).toBe('monde');
    expect(zoneDuPrix({ nickname: 'Plus mensuel' })).toBe('monde');
  });
});

describe('prix', () => {
  it('writes euros with cents only when there are some', () => {
    expect(espaces(formatPrix(699, 'eur'))).toBe('6,99 €');
    expect(espaces(formatPrix(500, 'eur'))).toBe('5 €');
  });

  it('writes CFA francs without cents', () => {
    expect(espaces(formatPrix(1990, 'xof'))).toBe('1 990 F CFA');
    expect(espaces(formatPrix(16900, 'xaf'))).toBe('16 900 FCFA');
  });

  it('keeps « moins de … par jour » true', () => {
    expect(moinsDeParJour(5999, 'eur', 365)).toBe('17 centimes');
    expect(espaces(moinsDeParJour(1990, 'xof', 30))).toBe('67 F CFA');
  });
});
