import { type NextRequest } from 'next/server';
import { bucketRetours, estAdmin } from '@/libs/ouiread/retoursServeur';

// The screenshot of a « Signaler un problème » message, for /stats only.

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { user, admin } = await estAdmin(req);
  if (!user) return new Response(null, { status: 401 });
  if (!admin) return new Response(null, { status: 403 });
  const cle = new URL(req.url).searchParams.get('cle') ?? '';
  if (!/^retours\/[\w-]+\.(jpg|webp|png)$/.test(cle)) return new Response(null, { status: 400 });
  const o = await bucketRetours()?.get(cle);
  if (!o) return new Response(null, { status: 404 });
  return new Response(await o.arrayBuffer(), {
    headers: {
      'Content-Type': o.httpMetadata?.contentType ?? 'image/jpeg',
      'Cache-Control': 'private, no-store',
    },
  });
}
