import { getCloudflareContext } from '@opennextjs/cloudflare';

/** Goes on once the answer is sent, and when the reader has left: otherwise Cloudflare
 * stops what a request started with it. Never fails the request. */
export const enArrierePlan = (tache: Promise<unknown>): void => {
  const sure = tache.catch((e) => console.error('background task failed', e));
  try {
    getCloudflareContext().ctx.waitUntil(sure);
  } catch {
    // Outside Cloudflare (next dev, tests): it runs to its end by itself.
  }
};
