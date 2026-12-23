import { describe, expect, it, vi } from 'vitest';

// The stores give a price in millionths; everything here counts in cents, and the
// CFA francs have none (utils/prix.ts).

vi.mock('@/utils/iap', () => ({ IAPService: class {} }));

import { transformIAPProductToAvailablePlan } from '@/libs/payment/iap/client';
import { formatPrix } from '@/utils/prix';

const lu = (montant: number, devise: string) => {
  const p = transformIAPProductToAvailablePlan({
    id: 'lisetlead_plus:mensuel',
    title: '',
    description: '',
    price: '',
    priceCurrencyCode: devise,
    priceAmountMicros: montant * 1_000_000,
  });
  return formatPrix(p.price, p.currency).replace(/\s/g, ' ');
};

describe('a price from the store', () => {
  it('reads as the store will bill it', () => {
    expect(lu(6.99, 'EUR')).toBe('6,99 €');
    expect(lu(59.99, 'EUR')).toBe('59,99 €');
    expect(lu(5.3, 'CHF')).toBe('5,30 CHF');
    expect(lu(1990, 'XOF')).toBe('1 990 F CFA');
    expect(lu(1990, 'XAF')).toBe('1 990 FCFA');
  });
});
