import { describe, it, expect } from 'vitest';
import { adresseProuvee } from '@/libs/ouiread/lettre';

// Audit of 2 Dec 2026: accounts are confirmed automatically, so the Sunday
// letter only goes to an address the reader has proven is his.

describe('adresseProuvee', () => {
  it('trusts an address checked by Google or Apple', () => {
    expect(adresseProuvee({ provider: 'google' })).toBe(true);
    expect(adresseProuvee({ provider: 'email', providers: ['email', 'apple'] })).toBe(true);
  });

  it('trusts an address the reader confirmed from our link', () => {
    expect(adresseProuvee({ provider: 'email', nouvelles_email: { confirme: true } })).toBe(true);
  });

  it('does not trust an e-mail sign-up alone, whoever typed the address', () => {
    expect(adresseProuvee({ provider: 'email', providers: ['email'] })).toBe(false);
    expect(adresseProuvee({ nouvelles_email: { confirme: 'true' } })).toBe(false);
    expect(adresseProuvee({})).toBe(false);
  });
});
