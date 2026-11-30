import { beforeEach, describe, expect, it, vi } from 'vitest';

// The reading reminders' devices (audit of 30 Nov 2026): five per account at
// most (the newest), a token already stored moves to the account signed in now,
// stopping works for whoever holds the device, the site's « actives » comes
// from the server, and errors speak French.

const validateUserAndTokenMock = vi.fn();
let lignes: Array<{
  id: number;
  user_id: string;
  type: string;
  adresse: string;
  auth: string | null;
  vu_le: string;
}> = [];
const ecrits: Array<Record<string, unknown>> = [];
const effaces: number[][] = [];
let panne = false;

vi.mock('@/utils/access', () => ({
  validateUserAndToken: (...a: unknown[]) => validateUserAndTokenMock(...a),
}));
vi.mock('@/utils/supabase', () => ({
  createSupabaseAdminClient: () => ({
    from: () => {
      const filtres: Record<string, unknown> = {};
      const choisies = () =>
        lignes.filter((l) =>
          Object.entries(filtres).every(([c, v]) => (l as Record<string, unknown>)[c] === v),
        );
      const tri = () =>
        Object.assign(
          Promise.resolve({
            data: [...choisies()].sort((a, b) => b.vu_le.localeCompare(a.vu_le) || b.id - a.id),
            error: null,
          }),
          { order: tri },
        );
      const q: Record<string, unknown> = {
        select: () => q,
        eq: (c: string, v: unknown) => {
          filtres[c] = v;
          return q;
        },
        order: tri,
        maybeSingle: async () =>
          panne
            ? { data: null, error: { message: 'relation "notif_abonnements" boom' } }
            : { data: choisies()[0] ?? null, error: null },
        upsert: async (ligne: Record<string, unknown>) => {
          if (panne) return { error: { message: 'duplicate key value violates' } };
          ecrits.push(ligne);
          const avant = lignes.find((l) => l.adresse === ligne['adresse']);
          if (avant) Object.assign(avant, ligne);
          else lignes.push({ ...(ligne as (typeof lignes)[number]), id: lignes.length + 100 });
          return { error: null };
        },
        delete: () => ({
          in: async (_c: string, ids: number[]) => {
            effaces.push(ids);
            lignes = lignes.filter((l) => !ids.includes(l.id));
            return { error: null };
          },
          eq: async (_c: string, id: number) => {
            effaces.push([id]);
            lignes = lignes.filter((l) => l.id !== id);
            return { error: null };
          },
        }),
      };
      return q;
    },
  }),
}));

import { DELETE, POST } from '@/app/api/notifications/abonnement/route';
import { POST as ETAT } from '@/app/api/notifications/etat/route';

const JETON_FCM = 'f'.repeat(40);
const requete = (methode: string, corps: unknown) =>
  new Request('https://lisetlead.com/api/notifications/abonnement', {
    method: methode,
    headers: { authorization: 'Bearer x', 'content-type': 'application/json' },
    body: JSON.stringify(corps),
  });

beforeEach(() => {
  panne = false;
  lignes = [];
  ecrits.length = 0;
  effaces.length = 0;
  validateUserAndTokenMock.mockReset().mockResolvedValue({ user: { id: 'moi' } });
});

describe('POST /api/notifications/abonnement', () => {
  it('moves a token already stored to the account signed in now', async () => {
    lignes = [
      { id: 1, user_id: 'autre', type: 'fcm', adresse: JETON_FCM, auth: null, vu_le: '2026-11-01' },
    ];
    const r = await POST(requete('POST', { type: 'fcm', jeton: JETON_FCM }));
    expect(r.status).toBe(200);
    expect(lignes).toHaveLength(1);
    expect(lignes[0]!.user_id).toBe('moi');
  });

  it('keeps the five most recently seen devices of the account', async () => {
    lignes = Array.from({ length: 6 }, (_, i) => ({
      id: i + 1,
      user_id: 'moi',
      type: 'fcm',
      adresse: `${'a'.repeat(39)}${i}`,
      auth: null,
      vu_le: `2026-11-0${i + 1}`,
    }));
    await POST(requete('POST', { type: 'fcm', jeton: JETON_FCM }));
    const miens = lignes.filter((l) => l.user_id === 'moi');
    expect(miens).toHaveLength(5);
    // The two oldest went; the new one stays.
    expect(effaces.flat().sort()).toEqual([1, 2]);
    expect(miens.some((l) => l.adresse === JETON_FCM)).toBe(true);
  });

  it('answers in French, never with the database’s words', async () => {
    validateUserAndTokenMock.mockResolvedValueOnce({ user: null });
    const sans = await POST(requete('POST', { type: 'fcm', jeton: JETON_FCM }));
    expect(sans.status).toBe(401);
    expect((await sans.json()).error).toMatch(/Connectez-vous/);
    const mauvais = await POST(requete('POST', { type: 'web', abonnement: {} }));
    expect((await mauvais.json()).error).toMatch(/ne peut pas recevoir/);
    panne = true;
    const casse = await POST(requete('POST', { type: 'fcm', jeton: JETON_FCM }));
    expect(casse.status).toBe(500);
    const { error } = await casse.json();
    expect(error).toMatch(/Réessayez/);
    expect(error).not.toMatch(/duplicate|key|violates/);
  });
});

describe('DELETE /api/notifications/abonnement', () => {
  it('stops a phone given to another account: the token is the proof', async () => {
    lignes = [
      { id: 7, user_id: 'autre', type: 'apns', adresse: 'ab'.repeat(32), auth: null, vu_le: 'x' },
    ];
    const r = await DELETE(requete('DELETE', { adresse: 'ab'.repeat(32) }));
    expect(r.status).toBe(200);
    expect(lignes).toHaveLength(0);
  });

  it('stops a browser of another account only with its secret auth key', async () => {
    const adresse = 'https://fcm.googleapis.com/fcm/send/abc';
    lignes = [{ id: 8, user_id: 'autre', type: 'web', adresse, auth: 'secret', vu_le: 'x' }];
    const sans = await DELETE(requete('DELETE', { adresse }));
    expect(sans.status).toBe(403);
    expect((await sans.json()).error).toMatch(/autre compte/);
    expect(lignes).toHaveLength(1);
    const avec = await DELETE(requete('DELETE', { adresse, auth: 'secret' }));
    expect(avec.status).toBe(200);
    expect(lignes).toHaveLength(0);
  });

  it('stops the account’s own device, and is fine when nothing is stored', async () => {
    const adresse = 'https://fcm.googleapis.com/fcm/send/mien';
    lignes = [{ id: 9, user_id: 'moi', type: 'web', adresse, auth: 'k', vu_le: 'x' }];
    expect((await DELETE(requete('DELETE', { adresse }))).status).toBe(200);
    expect(lignes).toHaveLength(0);
    expect((await DELETE(requete('DELETE', { adresse }))).status).toBe(200);
  });
});

describe('POST /api/notifications/etat', () => {
  it('says « actif » only for a device of this account', async () => {
    const adresse = 'https://fcm.googleapis.com/fcm/send/x';
    lignes = [{ id: 3, user_id: 'autre', type: 'web', adresse, auth: 'k', vu_le: 'x' }];
    const autre = await ETAT(requete('POST', { adresse }));
    expect(await autre.json()).toEqual({ actif: false });
    lignes[0]!.user_id = 'moi';
    const mien = await ETAT(requete('POST', { adresse }));
    expect(await mien.json()).toEqual({ actif: true });
  });
});
