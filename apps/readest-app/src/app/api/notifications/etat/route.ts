import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { json } from '../serveur';

// POST { adresse } -> { actif }: whether this device (a browser's push endpoint)
// receives the reminders for the account signed in now. The site shows
// « actives » only when the server says so (audit of 30 Nov 2026: the browser's
// own subscription was taken at its word, even when the server had dropped it
// or gave it to another account). POST, so the endpoint never sits in an address.

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: 'Connectez-vous pour gérer les rappels de lecture.' }, 401);
  const body = (await req.json().catch(() => null)) as { adresse?: unknown } | null;
  if (typeof body?.adresse !== 'string' || !body.adresse) {
    return json({ error: 'Cet appareil ne peut pas recevoir les rappels de lecture.' }, 400);
  }
  const { data, error } = await createSupabaseAdminClient()
    .from('notif_abonnements')
    .select('id')
    .eq('adresse', body.adresse)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) {
    console.error('notif_abonnements:', error.message);
    return json({ error: 'Les rappels ne répondent pas. Réessayez dans un instant.' }, 503);
  }
  return json({ actif: !!data });
}
