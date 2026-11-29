import { type NextRequest } from 'next/server';
import { validateUserAndToken } from '@/utils/access';
import { lireEnvoi, type Retour } from '@/libs/ouiread/retours';
import { bucketRetours, estAdmin } from '@/libs/ouiread/retoursServeur';

// « Signaler un problème » (libs/ouiread/retours.ts). POST: anyone may send,
// signed in or not (a visitor stuck before signing up is the one we most need
// to hear). GET: the messages for /stats, for the accounts in admins_stats.
// Each message is a JSON file in the app's R2 bucket (binding VOICE_CACHE =
// ouiread-livres) under retours/, its screenshot next to it; the key starts
// with the date so the newest sorts last, and ends with a random id.

export const dynamic = 'force-dynamic';

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

const decoder = (b64: string) => {
  const bin = atob(b64);
  const octets = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) octets[i] = bin.charCodeAt(i);
  return octets;
};

export async function POST(req: NextRequest) {
  const lu = lireEnvoi(await req.json().catch(() => null));
  if (!lu.ok) return json({ error: lu.erreur }, 400);
  const bucket = bucketRetours();
  if (!bucket) return json({ error: 'STORAGE_UNAVAILABLE' }, 503);

  const auth = req.headers.get('authorization');
  const { user } = auth ? await validateUserAndToken(auth) : { user: null };
  const le = new Date().toISOString();
  const id = `${le.replace(/[:.]/g, '-')}-${crypto.randomUUID()}`;
  const { capture, email, ...envoi } = lu.envoi;

  let cleCapture: string | null = null;
  if (capture) {
    const [entete, b64] = capture.split(',');
    const type = /image\/(jpeg|webp|png)/.exec(entete ?? '')?.[0] ?? 'image/jpeg';
    cleCapture = `retours/${id}.${type.split('/')[1] === 'jpeg' ? 'jpg' : type.split('/')[1]}`;
    await bucket.put(cleCapture, decoder(b64 ?? ''), { httpMetadata: { contentType: type } });
  }

  const retour: Retour = {
    ...envoi,
    id,
    le,
    email: user?.email ?? email ?? null,
    compte: user?.id ?? null,
    appareil: req.headers.get('user-agent')?.slice(0, 400) ?? null,
    pays: req.headers.get('cf-ipcountry')?.toUpperCase() ?? null,
    capture: cleCapture,
  };
  await bucket.put(`retours/${id}.json`, JSON.stringify(retour), {
    httpMetadata: { contentType: 'application/json' },
  });
  return json({ ok: true, id });
}

export async function GET(req: NextRequest) {
  const { user, admin } = await estAdmin(req);
  if (!user) return json({ error: 'NOT_AUTHENTICATED' }, 401);
  if (!admin) return json({ error: 'FORBIDDEN' }, 403);
  const bucket = bucketRetours();
  if (!bucket) return json({ error: 'STORAGE_UNAVAILABLE' }, 503);

  // Kept 12 months at most (privacy policy): older messages and their
  // screenshots go whenever the owner opens /stats.
  const limite = `retours/${new Date(Date.now() - 365 * 86_400_000).toISOString().replace(/[:.]/g, '-')}`;
  const cles: string[] = [];
  const perimes: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: 'retours/', limit: 1000, cursor });
    for (const o of page.objects) {
      if (o.key < limite) perimes.push(o.key);
      else if (o.key.endsWith('.json')) cles.push(o.key);
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  for (let i = 0; i < perimes.length; i += 1000) {
    await bucket.delete(perimes.slice(i, i + 1000)).catch(() => undefined);
  }

  cles.sort().reverse();
  const retours = (
    await Promise.all(
      cles.slice(0, 50).map(async (cle) => {
        try {
          const o = await bucket.get(cle);
          return o ? (JSON.parse(await o.text()) as Retour) : null;
        } catch {
          return null;
        }
      }),
    )
  ).filter((r): r is Retour => !!r);
  return json({ total: cles.length, retours });
}
