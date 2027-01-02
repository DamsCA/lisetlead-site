import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// « Je m’inscris » (utils/inscriptionDefi.ts): what somebody without an account asked for is
// kept while they make one, and done when they are back.

let token: string | null = null;
vi.mock('@/utils/access', () => ({ getAccessToken: async () => token }));

import { inscrireAuDefi, noterDemande, reprendreInscription } from '@/utils/inscriptionDefi';

const appels = vi.fn();
let statut = 200;
const le = (date: string) => vi.useFakeTimers({ now: new Date(date), toFake: ['Date'] });

beforeEach(() => {
  le('2027-01-01T18:00:00Z');
  token = 'jeton';
  statut = 200;
  localStorage.clear();
  appels.mockReset();
  vi.stubGlobal('fetch', async (adresse: string, options: RequestInit) => {
    appels(new URL(adresse, 'https://lisetlead.com').pathname, options.method);
    return new Response('{}', { status: statut });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('signing up for the reading challenge', () => {
  it('does it in one tap for a reader who is signed in', async () => {
    expect(await inscrireAuDefi()).toBe(true);
    expect(appels).toHaveBeenCalledWith('/api/defi/inscription', 'POST');
  });

  it('signs up once somebody who had asked for it is back with an account', async () => {
    token = null;
    noterDemande();
    expect(await reprendreInscription()).toBe(false);
    expect(appels).not.toHaveBeenCalled();
    token = 'jeton';
    expect(await reprendreInscription()).toBe(true);
    expect(await reprendreInscription()).toBe(false);
    expect(appels).toHaveBeenCalledTimes(1);
  });

  it('asks nothing for those who never tapped the button', async () => {
    expect(await reprendreInscription()).toBe(false);
    expect(appels).not.toHaveBeenCalled();
  });

  it('keeps the request while the server does not answer, for a day, for this round', async () => {
    noterDemande();
    statut = 503;
    expect(await reprendreInscription()).toBe(false);
    statut = 200;
    le('2027-01-02T17:00:00Z');
    expect(await reprendreInscription()).toBe(true);
    noterDemande();
    le('2027-01-03T18:00:00Z');
    expect(await reprendreInscription()).toBe(false);
    le('2027-01-31T23:00:00Z');
    noterDemande();
    le('2027-02-01T01:00:00Z');
    expect(await reprendreInscription()).toBe(false);
  });
});
