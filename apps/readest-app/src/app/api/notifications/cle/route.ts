import { clePublique } from '@/libs/ouiread/webpush';
import { cleVapid } from '../serveur';

// GET -> { cle }: the public half of the site's VAPID key, which a browser needs
// to subscribe (PushManager.subscribe, applicationServerKey). Public by nature.

export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const jwk = cleVapid();
  if (!jwk) return Response.json({ error: 'VAPID_JWK manquante' }, { status: 503 });
  return Response.json(
    { cle: clePublique(jwk) },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
