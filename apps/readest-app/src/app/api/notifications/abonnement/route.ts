import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { adresseValide, depuisBase64url } from '@/libs/ouiread/webpush';
import { APPAREILS_MAX, JETON_APNS, JETON_FCM } from '@/libs/ouiread/notifications';
import { appareilDe, json } from '../serveur';

// One device of the signed-in reader starts (POST) or stops (DELETE) receiving
// the notifications (libs/ouiread/notifications.ts).
// POST { type: 'web', abonnement: PushSubscriptionJSON }
// POST { type: 'fcm', jeton } — the Android app's Firebase token
// POST { type: 'apns', jeton } — the iPhone app's Apple device token (hex)
// DELETE { adresse, auth? } — the subscription's endpoint (and its auth key),
//   or the app's token.
// A device that another account used before follows the account signed in now.
// An account keeps APPAREILS_MAX devices at most, the most recently seen ones.
// Stopping works whatever account the device was given to: holding the token
// (the app's) or the endpoint and its secret auth key (a browser's) proves it
// is this device (audit of 30 Nov 2026: a second account on the same phone
// could not stop the first one's reminders).

export const dynamic = 'force-dynamic';

const ERREURS = {
  connexion: 'Connectez-vous pour gérer les rappels de lecture.',
  demande: 'Cet appareil ne peut pas recevoir les rappels de lecture.',
  autre: 'Cet appareil reçoit les rappels d’un autre compte.',
  serveur: 'Les rappels de lecture n’ont pas pu être enregistrés. Réessayez dans un instant.',
};

const cleValide = (texte: unknown, octets: number, debut?: number): texte is string => {
  if (typeof texte !== 'string' || texte.length > 200) return false;
  try {
    const cle = depuisBase64url(texte);
    return cle.length === octets && (debut === undefined || cle[0] === debut);
  } catch {
    return false;
  }
};

type Admin = ReturnType<typeof createSupabaseAdminClient>;

/** Keeps the account's APPAREILS_MAX most recently seen devices, removes the others. */
const garderLesDerniers = async (admin: Admin, userId: string) => {
  const { data, error } = await admin
    .from('notif_abonnements')
    .select('id')
    .eq('user_id', userId)
    .order('vu_le', { ascending: false })
    .order('id', { ascending: false });
  if (error) throw new Error(error.message);
  const enTrop = ((data ?? []) as { id: number }[]).slice(APPAREILS_MAX).map((r) => r.id);
  if (!enTrop.length) return;
  const { error: e } = await admin.from('notif_abonnements').delete().in('id', enTrop);
  if (e) throw new Error(e.message);
};

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: ERREURS.connexion }, 401);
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
  if (!ligne) return json({ error: ERREURS.demande }, 400);

  const admin = createSupabaseAdminClient();
  // The token is unique: a device already stored moves to this account.
  const { error } = await admin
    .from('notif_abonnements')
    .upsert(
      { ...ligne, user_id: user.id, vu_le: new Date().toISOString() },
      { onConflict: 'adresse' },
    );
  if (error) {
    console.error('notif_abonnements:', error.message);
    return json({ error: ERREURS.serveur }, 500);
  }
  try {
    await garderLesDerniers(admin, user.id);
  } catch (e) {
    // The device is recorded; the cleaning is done again at the next subscription.
    console.error('notif_abonnements (5 au plus):', (e as Error).message);
  }
  return json({ ok: true });
}

export async function DELETE(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: ERREURS.connexion }, 401);
  const body = (await req.json().catch(() => null)) as {
    adresse?: unknown;
    auth?: unknown;
  } | null;
  if (typeof body?.adresse !== 'string' || !body.adresse) {
    return json({ error: ERREURS.demande }, 400);
  }
  const admin = createSupabaseAdminClient();
  const { data: ligne, error } = await admin
    .from('notif_abonnements')
    .select('id, user_id, type, auth')
    .eq('adresse', body.adresse)
    .maybeSingle();
  if (error) {
    console.error('notif_abonnements:', error.message);
    return json({ error: ERREURS.serveur }, 500);
  }
  // Nothing stored for this device: it is already stopped.
  if (!ligne) return json({ ok: true });
  const appareil = ligne as { id: number; user_id: string; type: string; auth: string | null };
  const sienne =
    appareil.user_id === user.id ||
    // The app's token is the proof the caller holds the phone.
    appareil.type !== 'web' ||
    // A browser proves it with the subscription's secret auth key.
    (typeof body.auth === 'string' && !!appareil.auth && body.auth === appareil.auth);
  if (!sienne) return json({ error: ERREURS.autre }, 403);
  const { error: e } = await admin.from('notif_abonnements').delete().eq('id', appareil.id);
  if (e) {
    console.error('notif_abonnements:', e.message);
    return json({ error: ERREURS.serveur }, 500);
  }
  return json({ ok: true });
}
