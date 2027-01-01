import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';

// ESSAI, chez GitHub seulement : le mois gagne sur une vraie base Supabase, neuve et vide
// (les vraies tables, le vrai jeton). Aucun vrai lecteur, aucun vrai compte.
const ADRESSE = process.env['SUPABASE_URL']!;
if (!/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(ADRESSE)) throw new Error('base locale seulement');
const sans = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(ADRESSE, process.env['SUPABASE_ADMIN_KEY']!, sans);
const ok = <T>(r: { data: T; error: unknown }) => {
  if (r.error) throw new Error(JSON.stringify(r.error));
  return r.data;
};
const formule = (jeton: string) =>
  JSON.parse(Buffer.from(jeton.split('.')[1]!, 'base64url').toString('utf8')).plan;
const ids: Record<string, string> = {};
const entrer = async (nom: string) => {
  const c = createClient(ADRESSE, process.env['SUPABASE_ANON_KEY']!, sans);
  const { session } = ok(
    await c.auth.signInWithPassword({ email: `${nom}@essai.test`, password: 'essai-essai' }),
  );
  return { c, jeton: session!.access_token };
};
type Entree = Awaited<ReturnType<typeof entrer>>;
/** Ce que fait l'appli a chaque ouverture. */
const rouvrir = async (e: Entree) => formule(ok(await e.c.auth.refreshSession()).session!.access_token);

beforeAll(async () => {
  for (const nom of ['organisateur', 'dix', 'vingt', 'neuf', 'abonne', 'essai']) {
    ids[nom] = ok(
      await admin.auth.admin.createUser({ email: `${nom}@essai.test`, password: 'essai-essai', email_confirm: true }),
    ).user!.id;
  }
  const lit = (nom: string, n: number, minutes: number) =>
    Array.from({ length: n }, (_, i) => ({
      user_id: ids[nom], usage_type: 'defi_minutes', usage_date: `2027-01-${String(8 + i).padStart(2, '0')}`, count: minutes,
    }));
  const { TYPE_MINUTES } = await import('@/libs/ouiread/defi');
  ok(await admin.from('admins_stats').insert({ user_id: ids['organisateur'] }));
  ok(await admin.from('usage_stats').insert(
    [...lit('dix', 10, 15), ...lit('vingt', 20, 40), ...lit('neuf', 9, 120), ...lit('abonne', 12, 15), ...lit('essai', 11, 15)]
      .map((l) => ({ ...l, usage_type: TYPE_MINUTES })),
  ));
  ok(await admin.from('profiles').insert(Object.entries(ids).map(([pseudo, user_id]) => ({ user_id, pseudo }))));
  ok(await admin.from('plans').update({ plan: 'plus' }).eq('id', ids['abonne']));
  ok(await admin.from('store_subscriptions').insert({
    user_id: ids['essai'], platform: 'ios', original_id: '2000001', product_id: 'lisetlead.plus.mensuel', status: 'active',
    expires_at: new Date(Date.now() + 40 * 86_400_000).toISOString(),
  }));
  vi.useFakeTimers({ toFake: ['Date'] });
}, 60_000);
afterAll(() => vi.useRealTimers());

it('le mois gagne, du don a sa fin, avec les vrais jetons', async () => {
  const { GET, POST } = await import('@/app/api/defi/bilan/mois/route');
  const { etatEssai } = await import('@/libs/payment/stripe/server');
  const { zoneAbonne } = await import('@/libs/ouiread/zoneAbonne');
  const vu: Record<string, unknown> = {};
  const poste = async (e: Entree, corps: unknown) => {
    const r = await POST(new Request('https://lisetlead.com/x', { method: 'POST', headers: { authorization: `Bearer ${e.jeton}` }, body: JSON.stringify(corps) }));
    return { statut: r.status, ...(await r.json()) };
  };
  const fin = async (e: Entree) => (await GET(new Request('https://lisetlead.com/x', { headers: { authorization: `Bearer ${e.jeton}` } }))).json();
  const lignes = async () => ok(await admin.from('store_subscriptions').select('*').eq('product_id', 'defi.mois').order('id'));

  vi.setSystemTime(new Date());
  const lui = await entrer('organisateur');
  const dix = await entrer('dix');
  const neuf = await entrer('neuf');
  expect([formule(dix.jeton), formule(neuf.jeton)]).toEqual(['free', 'free']);

  // Un lecteur ne se donne pas un mois : ni par la route, ni dans la table.
  vi.setSystemTime(new Date('2027-02-01T05:00:00Z'));
  expect((await poste(dix, { manche: '2027-01', essai: false })).statut).toBe(403);
  const triche = await dix.c.from('store_subscriptions').insert({
    user_id: ids['dix'], platform: 'android', original_id: 'triche', product_id: 'defi.mois', status: 'active', expires_at: '2099-01-01T00:00:00Z',
  });
  vu['triche'] = triche.error?.message;
  expect(triche.error).toBeTruthy();
  expect(await lignes()).toEqual([]);

  // Avant la fin : rien. A blanc : la liste, et rien d'ecrit.
  vi.setSystemTime(new Date('2027-01-31T23:59:00Z'));
  expect((await poste(lui, { manche: '2027-01', essai: false })).statut).toBe(409);
  vi.setSystemTime(new Date('2027-02-01T05:00:00Z'));
  const blanc = await poste(lui, { manche: '2027-01' });
  vu['a blanc'] = blanc;
  expect(await lignes()).toEqual([]);

  // Le 1er fevrier.
  const don = await poste(lui, { manche: '2027-01', essai: false });
  vu['don'] = don.resultats;
  expect(Object.fromEntries(don.resultats.map((l: { pseudo: string; etat: string }) => [l.pseudo, l.etat]))).toEqual({
    vingt: 'donné', dix: 'donné', abonne: 'a déjà Plus : à régler à la main', essai: 'a déjà Plus : à régler à la main',
  });
  const donnees = await lignes();
  expect(donnees.map((l) => l.expires_at)).toEqual(Array(2).fill('2027-03-02T12:00:00+00:00'));
  await poste(lui, { manche: '2027-01', essai: false });
  expect(await lignes()).toEqual(donnees);

  // L'appli rouverte : Plus. Les autres, comme avant.
  expect(await rouvrir(dix)).toBe('plus');
  expect(formule((await entrer('vingt')).jeton)).toBe('plus');
  expect(await rouvrir(neuf)).toBe('free');
  expect(await fin(dix)).toEqual({ fin: '2027-03-01' });
  expect(await fin(await entrer('abonne'))).toEqual({ fin: null });
  expect(await fin(await entrer('essai'))).toEqual({ fin: null });
  expect(await etatEssai(ids['dix']!)).toEqual({ essai: true, finEssai: null });
  expect(await etatEssai(ids['essai']!)).toEqual({ essai: false, finEssai: null });
  expect(await zoneAbonne(ids['dix']!, 'CM')).toBe('monde');

  // Le mois passe : il s'arrete tout seul, sans que personne n'ecrive rien d'autre.
  ok(await admin.from('store_subscriptions').update({ expires_at: new Date(Date.parse('2026-12-31T00:00:00Z')).toISOString() }).eq('product_id', 'defi.mois').eq('user_id', ids['dix']));
  expect(await rouvrir(dix)).toBe('free');
  expect(await rouvrir(await entrer('vingt'))).toBe('plus');

  // Un compte supprime emporte sa ligne.
  ok(await admin.auth.admin.deleteUser(ids['vingt']!));
  expect((await lignes()).map((l) => l.user_id)).toEqual([ids['dix']]);
  console.log('VU', JSON.stringify(vu, null, 1));
}, 90_000);
