import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { aujourdhui, mancheDu, peutGagner, TYPE_INSCRIPTION } from '@/libs/ouiread/defi';
import { oublierLaBase } from '../cache';
import { json } from '../serveur';

// POST -> the reader signs up for the round of the day (libs/ouiread/defi.ts): one row
// in usage_stats, dated from the round's first day, so a second tap changes nothing.
// It says « I will be there », and the page shows how many they are. It is not a
// condition: the rules ask for an account and for the days read, nothing else.
export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: 'NOT_AUTHENTICATED' }, 401);

  const jour = aujourdhui();
  const manche = mancheDu(jour);
  // Too few days left to win anything: nobody is signed up for that.
  if (!peutGagner(manche, jour)) return json({ inscrit: false, raison: 'trop_tard' }, 409);

  const { error } = await createSupabaseAdminClient()
    .from('usage_stats')
    .upsert(
      {
        user_id: user.id,
        usage_type: TYPE_INSCRIPTION,
        usage_date: manche.debut,
        count: 1,
        metadata: { le: new Date().toISOString() },
      },
      { onConflict: 'user_id,usage_type,usage_date', ignoreDuplicates: true },
    );
  if (error) {
    console.error('defi/inscription:', error.message);
    return json({ error: 'L’inscription n’a pas pu être enregistrée. Réessayez.' }, 503);
  }
  await oublierLaBase(manche);
  return json({ inscrit: true });
}
