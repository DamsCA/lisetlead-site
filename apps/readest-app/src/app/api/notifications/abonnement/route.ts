import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { adresseValide, depuisBase64url } from '@/libs/ouiread/webpush';
import { JETON_APNS, JETON_FCM } from '@/libs/ouiread/notifications';
import { appareilDe, json } from '../serveur';

// One device of the signed-in reader starts (POST) or stops (DELETE) receiving
// the notifications (libs/ouiread/notifications.ts).
// POST { type: 'web', abonnement: PushSubscriptionJSON }
// POST { type: 'fcm', jeton } — the Android app's Firebase token
// POST { type: 'apns', jeton } — the iPhone app's Apple device token (hex)
// DELETE { adresse } — the subscription's endpoint, or the app's token.
// A device that another account used before follows the account signed in now.

export const dynamic = 'force-dynamic';

const cleValide = (texte: unknown, octets: number, debut?: number): texte is string => {
  if (typeof texte !== 'string' || texte.length > 200) return false;
  try {
    const cle = depuisBase64url(texte);
    return cle.length === octets && (debut === undefined || cle[0] === debut);
  } catch {
    return false;
  }
};

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: 'NOT_AUTHENTICATED' }, 401);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;

  let ligne: Record<string, unknown> | null = null;
  if (body?.['type'] === 'web') {
    const ab = (body['abonnement'] ?? {}) as {
      endpoint?: unknown;
      keys?: { p256dh?: unknown; auth?: unknown };
    };
    if (
      adresseValide(ab.endpoint) &&
      cleValide(ab.keys?.p256dh, 65, 4) &&
      cleValide(ab.keys?.auth, 16)
    ) {
      ligne = {
        type: 'web',
        adresse: ab.endpoint,
        p256dh: ab.keys.p256dh,
        auth: ab.keys.auth,
        appareil: appareilDe(req.headers.get('user-agent') ?? ''),
      };
    }
  } else if (body?.['type'] === 'fcm' || body?.['type'] === 'apns') {
    const type = body['type'];
    const jeton = typeof body['jeton'] === 'string' ? body['jeton'] : '';
    if (type === 'fcm' ? JETON_FCM.test(jeton) : JETON_APNS.test(jeton)) {
      ligne = {
        type,
        adresse: type === 'apns' ? jeton.toLowerCase() : jeton,
        p256dh: null,
        auth: null,
        appareil: type === 'apns' ? 'iPhone · appli' : 'Android · appli',
      };
    }
  }
  if (!ligne) return json({ error: 'BAD_REQUEST' }, 400);

  const { error } = await createSupabaseAdminClient()
    .from('notif_abonnements')
    .upsert(
      { ...ligne, user_id: user.id, vu_le: new Date().toISOString() },
      { onConflict: 'adresse' },
    );
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
}

export async function DELETE(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: 'NOT_AUTHENTICATED' }, 401);
  const body = (await req.json().catch(() => null)) as { adresse?: unknown } | null;
  if (typeof body?.adresse !== 'string' || !body.adresse) {
    return json({ error: 'BAD_REQUEST' }, 400);
  }
  const { error } = await createSupabaseAdminClient()
    .from('notif_abonnements')
    .delete()
    .eq('user_id', user.id)
    .eq('adresse', body.adresse);
  if (error) return json({ error: error.message }, 500);
  return json({ ok: true });
}
