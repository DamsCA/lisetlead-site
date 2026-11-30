import { getSubscriptionPlan } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { CATALOGUE } from '@/libs/ouiread/catalogue';
import { livreAchete } from '@/libs/payment/stripe/livre';
import { Jour, Manche, mancheDu, TYPE_LIVRES, TYPE_MINUTES } from '@/libs/ouiread/defi';

// Shared by the challenge routes (api/defi/*). Rows live in public.usage_stats.

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export type Ligne = {
  user_id: string;
  usage_type: string;
  usage_date: string;
  count: number;
  metadata: Record<string, unknown> | null;
};

/** The round named by ?manche=YYYY-MM, or today's. */
export const mancheDemandee = (id: string | null, aujourdhuiUtc: string): Manche => {
  if (id && /^\d{4}-\d{2}$/.test(id)) return mancheDu(id === '2026-12' ? '2026-12-01' : `${id}-01`);
  return mancheDu(aujourdhuiUtc);
};

/** Every challenge row of a round (optionally one reader's), page by page. */
export const lignesDeLaManche = async (
  manche: Manche,
  userId?: string,
  types = [TYPE_MINUTES, TYPE_LIVRES],
) => {
  const supabase = createSupabaseAdminClient();
  const lignes: Ligne[] = [];
  for (let page = 0; page < 50; page++) {
    let q = supabase
      .from('usage_stats')
      .select('user_id, usage_type, usage_date, count, metadata')
      .in('usage_type', types)
      .gte('usage_date', manche.debut)
      .lte('usage_date', manche.fin)
      .order('user_id')
      .order('usage_date')
      .order('usage_type')
      .range(page * 1000, page * 1000 + 999);
    if (userId) q = q.eq('user_id', userId);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    lignes.push(...((data ?? []) as Ligne[]));
    if (!data || data.length < 1000) break;
  }
  return lignes;
};

/** Rows grouped per reader, then per day. */
export const joursParLecteur = (lignes: Ligne[]) => {
  const parLecteur = new Map<string, Map<string, Jour>>();
  for (const l of lignes) {
    let jours = parLecteur.get(l.user_id);
    if (!jours) parLecteur.set(l.user_id, (jours = new Map()));
    const j = jours.get(l.usage_date) ?? { jour: l.usage_date, minutes: 0, livres: 0 };
    if (l.usage_type === TYPE_MINUTES) j.minutes += Number(l.count) || 0;
    if (l.usage_type === TYPE_LIVRES) j.livres += Number(l.count) || 0;
    jours.set(l.usage_date, j);
  }
  return new Map([...parLecteur].map(([id, jours]) => [id, [...jours.values()]]));
};

/** Accounts that do not compete (the organizer's, the store review account): ids in DEFI_EXCLUS. */
export const exclus = () =>
  new Set(
    (process.env['DEFI_EXCLUS'] ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

export const HASH = /^[0-9a-z_-]{6,80}$/i;

/**
 * Whether a finished book is one the reader really has (api/defi/livre), so an
 * invented fingerprint earns nothing (audit of 30 Nov 2026). A book reaches the
 * account in three ways, all found here:
 * - the website pushes every book of the library to `books` once signed in
 *   (hooks/useBooksSync, every few seconds), sent to the cloud or not;
 * - the phone app sends the file first (/api/storage/upload writes `files`),
 *   then writes `books` (lisetlead-app src/lib/books.ts uploadBook);
 * - the welcome books are written to `books` by the server itself
 *   (libs/ouiread/welcomeGift.ts); a book removed later keeps its row
 *   (deleted_at), so it still counts.
 * A book of the Lis et Lead library (catalogue, its fingerprint in
 * public/catalogue/liste.json) also counts for a reader allowed to open it
 * (Plus, or bought on its own): on the phone it may not have reached the
 * account yet. Throws on a database error (the caller asks to try again).
 */
export const livreDuLecteur = async (
  userId: string,
  token: string,
  hash: string,
): Promise<boolean> => {
  const supabase = createSupabaseAdminClient();
  const [livres, fichiers] = await Promise.all([
    supabase.from('books').select('book_hash').eq('user_id', userId).eq('book_hash', hash).limit(1),
    supabase.from('files').select('book_hash').eq('user_id', userId).eq('book_hash', hash).limit(1),
  ]);
  if (livres.error) throw new Error(livres.error.message);
  if (fichiers.error) throw new Error(fichiers.error.message);
  if (livres.data?.length || fichiers.data?.length) return true;
  const duCatalogue = CATALOGUE.find((l) => l.hash === hash);
  if (!duCatalogue) return false;
  return getSubscriptionPlan(token) !== 'free' || (await livreAchete(userId, duCatalogue.id));
};
