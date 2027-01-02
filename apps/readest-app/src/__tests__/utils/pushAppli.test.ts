import { beforeEach, describe, expect, it, vi } from 'vitest';

// The notifications we send to the phone apps (utils/pushAppli.ts), with a pretend
// phone and a pretend server.

let appli = true;
let actives = true;
let compte: string | null = 'moi';
const telephone = { token: 'adresse-1', link: '', ancien: false };
const serveur = { ok: true, appels: [] as Array<{ methode: string; corps: unknown }> };

vi.mock('@/services/environment', () => ({
  isTauriAppPlatform: () => appli,
  ourApiUrl: (c: string) => c,
}));
vi.mock('@/utils/access', () => ({
  getAccessToken: async () => (compte ? 'jeton' : null),
  getUserID: async () => compte,
}));
vi.mock('@/utils/rappelAppli', () => ({
  etatRappelQuotidien: async () => (actives ? 'actives' : 'a_proposer'),
}));
vi.mock('@/utils/rappelNatif', () => ({
  pushToken: async () => {
    if (telephone.ancien) throw new Error('No command pushToken');
    return { type: 'fcm', token: telephone.token };
  },
  takePushLink: async () => {
    if (telephone.ancien) throw new Error('No command takePushLink');
    return { link: telephone.link };
  },
}));

const { lienDuPush, retirerPush, suivrePush } = await import('@/utils/pushAppli');

describe('the notifications we send to the phone apps', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2027-01-05T08:00:00Z') });
    localStorage.clear();
    appli = actives = true;
    compte = 'moi';
    Object.assign(telephone, { token: 'adresse-1', link: '', ancien: false });
    Object.assign(serveur, { ok: true, appels: [] });
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => {
      serveur.appels.push({ methode: o.method!, corps: JSON.parse(o.body as string) });
      return { ok: serveur.ok };
    });
  });

  it('gives the phone’s address once, then again after a week, or when it changes', async () => {
    await suivrePush();
    await suivrePush();
    expect(serveur.appels).toEqual([
      { methode: 'POST', corps: { type: 'fcm', jeton: 'adresse-1' } },
    ]);
    vi.setSystemTime(new Date('2027-01-13T08:00:00Z'));
    await suivrePush();
    expect(serveur.appels).toHaveLength(2);
    telephone.token = 'adresse-2';
    await suivrePush();
    compte = 'une-autre';
    await suivrePush();
    expect(serveur.appels).toHaveLength(4);
  });

  it('gives nothing without the reader’s yes, or without an account', async () => {
    actives = false;
    await suivrePush();
    actives = true;
    compte = null;
    await suivrePush();
    expect(serveur.appels).toEqual([]);
  });

  it('withdraws it once the reader turns the reminder off', async () => {
    await suivrePush();
    actives = false;
    await suivrePush();
    await suivrePush();
    expect(serveur.appels.slice(1)).toEqual([
      { methode: 'DELETE', corps: { adresse: 'adresse-1' } },
    ]);
  });

  it('withdraws it at the sign-out, and tries again later when the server did not answer', async () => {
    await suivrePush();
    serveur.ok = false;
    await retirerPush('jeton');
    serveur.ok = true;
    await retirerPush('jeton');
    await retirerPush('jeton');
    expect(serveur.appels.map((a) => a.methode)).toEqual(['POST', 'DELETE', 'DELETE']);
  });

  it('opens only a page of ours', async () => {
    telephone.link = '/defi';
    expect(await lienDuPush()).toBe('/defi');
    for (const link of ['', 'https://ailleurs.test', '//ailleurs.test', 'javascript:alert(1)']) {
      telephone.link = link;
      expect(await lienDuPush()).toBeNull();
    }
  });

  it('does nothing in an app from before them, nor on the site', async () => {
    telephone.ancien = true;
    await suivrePush();
    expect(await lienDuPush()).toBeNull();
    appli = false;
    await suivrePush();
    await retirerPush('jeton');
    expect(serveur.appels).toEqual([]);
  });
});
