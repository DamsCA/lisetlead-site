import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { aujourdhui, MINUTES_MAX_PAR_JOUR, TYPE_MINUTES } from '@/libs/ouiread/defi';
import { HASH, json } from '../serveur';

// POST { livre, mode: 'lecture' | 'ecoute' } -> one more minute in the reading
// challenge (libs/ouiread/defi.ts). The site and the app send it once a minute
// while the book is really read (pages turning) or listened to (voice playing).
// The server keeps its own clock: at most one minute every 50 seconds, and
// MINUTES_MAX_PAR_JOUR a day, whatever the client sends.
export const dynamic = 'force-dynamic';

const ECART_MIN_MS = 50_000;

type Meta = {
  dernier?: number;
  lecture?: number;
  ecoute?: number;
  parLivre?: Record<string, number>;
};

export async function POST(req: Request): Promise<Response> {
  const { user, token } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user || !token) return json({ error: 'NOT_AUTHENTICATED' }, 401);

  const body = (await req.json().catch(() => null)) as { livre?: unknown; mode?: unknown } | null;
  const livre = typeof body?.livre === 'string' && HASH.test(body.livre) ? body.livre : '';
  const mode = body?.mode === 'ecoute' ? 'ecoute' : 'lecture';

  const jour = aujourdhui();
  const maintenant = Date.now();
  const supabase = createSupabaseAdminClient();
  const { data: ligne, error } = await supabase
    .from('usage_stats')
    .select('count, metadata')
    .eq('user_id', user.id)
    .eq('usage_type', TYPE_MINUTES)
    .eq('usage_date', jour)
    .maybeSingle();
  if (error) return json({ error: error.message }, 500);

  const avant = Number(ligne?.count ?? 0);
  const meta = (ligne?.metadata ?? {}) as Meta;
  if (avant >= MINUTES_MAX_PAR_JOUR) return json({ minutes: avant, plafond: true });
  if (meta.dernier && maintenant - meta.dernier < ECART_MIN_MS) {
    return json({ minutes: avant, compte: false });
  }

  const parLivre = { ...(meta.parLivre ?? {}) };
  if (livre) parLivre[livre] = (parLivre[livre] ?? 0) + 1;
  const nouvelle: Meta = {
    dernier: maintenant,
    lecture: (meta.lecture ?? 0) + (mode === 'lecture' ? 1 : 0),
    ecoute: (meta.ecoute ?? 0) + (mode === 'ecoute' ? 1 : 0),
    parLivre,
  };

  if (!ligne) {
    const { error: e } = await supabase.from('usage_stats').insert({
      user_id: user.id,
      usage_type: TYPE_MINUTES,
      usage_date: jour,
      count: 1,
      metadata: nouvelle,
    });
    // Another minute got there first (two tabs): it counted, this one does not.
    if (e) return json({ minutes: avant, compte: false });
    return json({ minutes: 1, compte: true });
  }

  // Compare-and-set: only if nobody counted a minute since we read the row.
  const { data: maj, error: e } = await supabase
    .from('usage_stats')
    .update({ count: avant + 1, metadata: nouvelle, updated_at: new Date().toISOString() })
    .eq('user_id', user.id)
    .eq('usage_type', TYPE_MINUTES)
    .eq('usage_date', jour)
    .eq('count', avant)
    .select('count');
  if (e) return json({ error: e.message }, 500);
  if (!maj?.length) return json({ minutes: avant, compte: false });
  return json({ minutes: avant + 1, compte: true });
}
