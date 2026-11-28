import { createSupabaseAdminClient } from '@/utils/supabase';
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
