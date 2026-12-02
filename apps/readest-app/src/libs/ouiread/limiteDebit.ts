import { getCloudflareContext } from '@opennextjs/cloudflare';

// Per-IP limits for the routes anyone may call without an account (audit of
// 2 Dec 2026): « Signaler un problème » (api/retours) stores up to a
// screenshot per call in R2, the audience count (api/stats/evenement) adds a
// row to Supabase per call. The limits are Cloudflare's rate-limiting
// bindings declared in wrangler.toml ([[ratelimits]]); each binding counts
// per key on its own.
//
// When a binding is missing (tests, `next dev`) or fails, the request goes
// through: these routes must never break for a reader because of the limiter.

export type Limiteur = 'LIMITE_RETOURS' | 'LIMITE_EVENEMENTS';

interface RateLimitBinding {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
}

// Cloudflare sets CF-Connecting-IP itself on every request it receives; a
// client cannot choose it. X-Forwarded-For can be written by the client, so it
// is never used as the key.
export const cleIp = (req: Request): string =>
  req.headers.get('cf-connecting-ip')?.trim() || 'sans-ip';

/** true: the request may go on; false: this IP is over the limit. */
export const sousLaLimite = async (limiteur: Limiteur, req: Request): Promise<boolean> => {
  let binding: RateLimitBinding | undefined;
  try {
    binding = (getCloudflareContext().env as Record<string, unknown>)[limiteur] as
      | RateLimitBinding
      | undefined;
  } catch {
    return true;
  }
  if (!binding || typeof binding.limit !== 'function') return true;
  try {
    const { success } = await binding.limit({ key: cleIp(req) });
    return success !== false;
  } catch (error) {
    console.error(`${limiteur}:`, error);
    return true;
  }
};
