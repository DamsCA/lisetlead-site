import { aujourdhui, compter, type Jour, type Manche } from '@/libs/ouiread/defi';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { joursParLecteur, lignesDeLaManche, seriesDesLecteurs } from './serveur';

// The leaderboard's heavy part (every row of the round, every reader's points),
// computed at most once every DUREE_S seconds (audit of 30 Nov 2026: the public
// /api/defi/classement read the whole round from the database on every visit of
// the home page and /defi). Kept in Cloudflare's cache (caches.default, shared
// by the worker's instances in a data centre) and in this instance's memory;
// where neither exists (tests, Node), it is simply computed.

export const DUREE_S = 45;

export type Score = ReturnType<typeof compter> & { id: string; jours: Jour[] };
export type Profil = { pseudo: string | null; avatar_version: number | null };
export type Base = {
  calculeLe: number;
  /** Every reader with points, best first. */
  scores: Score[];
  /** The pseudo and photo of the first readers. */
  profils: Record<string, Profil>;
  /** Their days in a row, up to today. */
  series: Record<string, number>;
};

/** How many readers the leaderboard shows. */
export const TOP = 20;

/** Whose pseudo and photo the base keeps: the readers shown (one cache for every route). */
export const affiches = (horsConcours: Set<string>) => (scores: Score[]) =>
  scores
    .filter((s) => !horsConcours.has(s.id))
    .slice(0, TOP)
    .map((s) => s.id);

/** Ranks readers: points, then days read. */
export const ordre = (a: Score, b: Score) => b.points - a.points || b.joursLus - a.joursLus;

const memoire = new Map<string, Base>();

const cacheCloudflare = (): Cache | null =>
  (globalThis as { caches?: { default?: Cache } }).caches?.default ?? null;

const cleDe = (manche: Manche) =>
  `https://lisetlead.com/api/defi/classement/__base2?manche=${encodeURIComponent(manche.id)}`;

const calculer = async (manche: Manche, premiers: (scores: Score[]) => string[]) => {
  const lignes = await lignesDeLaManche(manche);
  const scores = [...joursParLecteur(lignes)]
    .map(([id, jours]) => ({ id, jours, ...compter(jours) }))
    .filter((s) => s.points > 0)
    .sort(ordre);
  const ids = premiers(scores);
  const profils: Record<string, Profil> = {};
  if (ids.length) {
    const { data } = await createSupabaseAdminClient()
      .from('profiles')
      .select('user_id, pseudo, avatar_version')
      .in('user_id', ids);
    for (const p of (data ?? []) as Array<Profil & { user_id: string }>) {
      profils[p.user_id] = { pseudo: p.pseudo, avatar_version: p.avatar_version };
    }
  }
  const lesPremiers = new Set(ids);
  const jour = aujourdhui();
  // A round that is over has no streak going on; an error costs the flames only.
  const series =
    jour <= manche.fin
      ? await seriesDesLecteurs(
          manche,
          scores.filter((s) => lesPremiers.has(s.id)),
          jour,
        ).catch(() => new Map<string, number>())
      : new Map<string, number>();
  return {
    calculeLe: Date.now(),
    scores,
    profils,
    series: Object.fromEntries(series),
  } satisfies Base;
};

/**
 * The round's leaderboard base, from the cache when it is under DUREE_S
 * seconds old. `premiers` says whose pseudo and photo to keep (the top).
 */
export const baseDuClassement = async (
  manche: Manche,
  premiers: (scores: Score[]) => string[],
): Promise<Base> => {
  const frais = (b: Base | undefined | null): b is Base =>
    !!b && Date.now() - b.calculeLe < DUREE_S * 1000;
  const enMemoire = memoire.get(manche.id);
  if (frais(enMemoire)) return enMemoire;

  const cache = cacheCloudflare();
  if (cache) {
    const trouve = await cache.match(cleDe(manche)).catch(() => undefined);
    const base = trouve ? ((await trouve.json().catch(() => null)) as Base | null) : null;
    if (frais(base)) {
      memoire.set(manche.id, base);
      return base;
    }
  }

  const base = await calculer(manche, premiers);
  memoire.set(manche.id, base);
  if (cache) {
    await cache
      .put(
        cleDe(manche),
        new Response(JSON.stringify(base), {
          headers: {
            'Content-Type': 'application/json',
            'Cache-Control': `public, max-age=${DUREE_S}`,
          },
        }),
      )
      .catch(() => undefined);
  }
  return base;
};

/** Forgets the memory copy (tests). */
export const viderCacheClassement = () => memoire.clear();
