import { beforeEach, describe, expect, it, vi } from 'vitest';

// The month's progress, kept by the account (utils/moisAppli.ts): two phones add up,
// and the one that is behind never erases what the other did.

vi.mock('@/libs/ouiread/mois/possible', () => ({ APERCU: false, MOIS_POSSIBLE: true }));
let compte: Record<string, unknown> | undefined;
const updateUser = vi.fn(async ({ data }: { data: { mois: Record<string, unknown> } }) => {
  compte = data.mois;
  return { error: null };
});
let connecte = true;
vi.mock('@/utils/supabase', () => ({
  supabase: {
    auth: {
      getUser: async () => ({
        data: { user: connecte ? { user_metadata: { mois: compte } } : null },
      }),
      updateUser: (x: never) => updateUser(x),
    },
  },
}));

const memoire = new Map<string, string>();
const neuf = async () => {
  vi.resetModules();
  const { MOIS } = await import('@/libs/ouiread/mois/mois');
  const { etatVide } = await import('@/libs/ouiread/mois/progression');
  const appli = await import('@/utils/moisAppli');
  const poser = (faits: Record<number, string>) =>
    memoire.set('lel-mois', JSON.stringify({ ...etatVide(MOIS.id), faits }));
  return { ...appli, id: MOIS.id, poser };
};

beforeEach(() => {
  memoire.clear();
  compte = undefined;
  connecte = true;
  updateUser.mockClear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => memoire.get(k) ?? null,
    setItem: (k: string, v: string) => void memoire.set(k, String(v)),
    removeItem: (k: string) => void memoire.delete(k),
  });
});

describe('the progress kept by the account', () => {
  it('a phone that is behind adds to it, and learns from it', async () => {
    const { copierMois, lireMois, id, poser } = await neuf();
    compte = { id, d: '2026-12-01', f: '1:0,2:1,3:2', t: '1' };
    poser({ 1: '2026-12-01', 4: '2026-12-05' });
    await copierMois();
    expect(compte).toEqual({ id, d: '2026-12-01', f: '1:0,2:1,3:2,4:4', t: '1' });
    expect(Object.keys(lireMois()!.faits)).toEqual(['1', '2', '3', '4']);
  });

  it('is not written again when nothing is new, whatever the order it comes in', async () => {
    const { copierMois, id, poser } = await neuf();
    compte = { d: '2026-12-01', f: '1:0', t: '', id };
    poser({ 1: '2026-12-01' });
    await copierMois();
    await copierMois();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it('waits for an account', async () => {
    const { copierMois, poser } = await neuf();
    connecte = false;
    poser({ 1: '2026-12-01' });
    await copierMois();
    expect(updateUser).not.toHaveBeenCalled();
    connecte = true;
    await copierMois();
    expect(updateUser).toHaveBeenCalledTimes(1);
  });
});
