import { describe, it, expect } from 'vitest';
import { zoneDeLAbonnement } from '@/libs/payment/stripe/zones';

// The allowances follow the price paid: the Stripe price on the site; in the
// stores, the reader's country, where that store has the Africa price.

describe('zone of a Plus subscriber', () => {
  it('follows the Stripe price, wherever the reader is', () => {
    expect(zoneDeLAbonnement({ source: 'stripe', zonePrix: 'afrique' }, 'FR')).toBe('afrique');
    expect(zoneDeLAbonnement({ source: 'stripe', zonePrix: 'monde' }, 'CM')).toBe('monde');
  });

  it('App Store: every African country has the Africa price', () => {
    expect(zoneDeLAbonnement({ source: 'boutique', plateforme: 'ios' }, 'BJ')).toBe('afrique');
    expect(zoneDeLAbonnement({ source: 'boutique', plateforme: 'ios' }, 'FR')).toBe('monde');
  });

  it('Google Play: only the countries given the Africa price', () => {
    expect(zoneDeLAbonnement({ source: 'boutique', plateforme: 'android' }, 'cm')).toBe('afrique');
    expect(zoneDeLAbonnement({ source: 'boutique', plateforme: 'android' }, 'BJ')).toBe('monde');
  });

  it('Plus given by hand gets the full allowance', () => {
    expect(zoneDeLAbonnement({ source: 'aucun' }, 'CM')).toBe('monde');
  });
});
