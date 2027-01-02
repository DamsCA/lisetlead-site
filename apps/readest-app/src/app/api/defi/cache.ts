import {
  aujourdhui,
  compter,
  type Jour,
  type Manche,
  surInscription,
  TYPE_INSCRIPTION,
} from '@/libs/ouiread/defi';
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
  /** Those who signed up (api/defi/inscription), the latest first. */
  inscrits: string[];
};

/** How many readers the leaderboard shows. */
export const TOP = 20;

/** Whose pseudo and photo the base keeps: the readers shown (one cache for every route). */
export const affiches =
  (horsConcours: Set<string>) =>
  (ids: string[]): string[] =>
    ids.filter((id) => !horsConcours.has(id)).slice(0, TOP);

/** Ranks readers: points, then days read. */
export const ordre = (a: Score, b: Score) => b.points - a.points || b.joursLus - a.joursLus;

const memoire = new Map<string, Base>();

const cacheCloudflare = (): Cache | null =>
  (globalThis as { caches?: { default?: Cache } }).caches?.default ?? null;

const cleDe = (manche: Manche) =>
  `https://lisetlead.com/api/defi/classement/__base3?manche=${encodeURIComponent(manche.id)}`;

/** The latest first. An error costs their number only, not the leaderboard. */
const inscritsDe = async (manche: Manche) => {
  if (!surInscription(manche)) return [];
  const lignes = await lignesDeLaManche(manche, undefined, [TYPE_INSCRIPTION]).catch(() => []);
  return lignes
    .map((l) => ({ id: l.user_id, le: String(l.metadata?.['le'] ?? '') }))
    .sort((a, b) => b.le.localeCompare(a.le))
    .map((l) => l.id);
};

const calculer = async (manche: Manche, premiers: (ids: string[]) => string[]) => {
  const [lignes, inscrits] = await Promise.all([lignesDeLaManche(manche), inscritsDe(manche)]);
  const scores = [...joursParLecteur(lignes)]
    .map(([id, jours]) => ({ id, jours, ...compter(jours) }))
    .filter((s) => s.points > 0)
    .sort(ordre);
  const ids = premiers(scores.map((s) => s.id));
  const profils: Record<string, Profil> = {};
  const montres = [...new Set([...ids, ...premiers(inscrits)])];
  if (montres.length) {
    const { data } = await createSupabaseAdminClient()
      .from('profiles')
      .select('user_id, pseudo, avatar_version')
      .in('user_id', montres);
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
    inscrits,
  } satisfies Base;
};

/**
 * The round's leaderboard base, from the cache when it is under DUREE_S
 * seconds old. `premiers` says whose pseudo and photo to keep (the top).
 */
export const baseDuClassement = async (
  manche: Manche,
  premiers: (ids: string[]) => string[],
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

/** Somebody has just signed up: the next answer counts them. */
export const oublierLaBase = async (manche: Manche) => {
  memoire.delete(manche.id);
  await cacheCloudflare()
    ?.delete(cleDe(manche))
    .catch(() => false);
};

/** Forgets the memory copy (tests). */
export const viderCacheClassement = () => memoire.clear();
