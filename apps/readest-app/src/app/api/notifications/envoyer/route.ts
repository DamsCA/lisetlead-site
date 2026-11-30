import { validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { aujourdhui } from '@/libs/ouiread/defi';
import { lireNotification } from '@/libs/ouiread/notifications';
import { toutesLesLignes } from '@/libs/ouiread/pages';
import { type Appareil, envoyerAuxAppareils, json, tousLesAppareils } from '../serveur';

// Sends one notification. Owner's accounts only (admins_stats), and sending to
// readers is the owner's yes on the exact text (his rule: nothing goes out
// without it). « essai » (the default) sends it to the caller's own devices
// alone, and does not count as his notification of the day.
// POST { titre, corps, lien, essai }
// For everyone, each reader gets at most one notification a day: the reader is
// written in notif_envois first, and a reader already there today is skipped.
// A call serves PAR_APPEL devices at most (Cloudflare limits the requests one
// call may make: one per device, two for an iPhone tried on Apple's sandbox,
// one for Google's access, and the database's own); « restants » says how many readers are left: call again with
// the same text until it is 0.

export const dynamic = 'force-dynamic';

const PAR_APPEL = 20;

export async function POST(req: Request): Promise<Response> {
  const { user } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user) return json({ error: 'NOT_AUTHENTICATED' }, 401);
  const admin = createSupabaseAdminClient();
  const { data: autorise } = await admin
    .from('admins_stats')
    .select('user_id')
    .eq('user_id', user.id)
    .maybeSingle();
  if (!autorise) return json({ error: 'FORBIDDEN' }, 403);

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const n = lireNotification(body);
  if (!n) return json({ error: 'titre, corps et lien requis (60 et 180 signes au plus)' }, 400);

  if (body?.['essai'] !== false) {
    const { data, error } = await admin
      .from('notif_abonnements')
      .select('id, user_id, type, adresse, p256dh, auth')
      .eq('user_id', user.id);
    if (error) return json({ error: error.message }, 500);
    const appareils = (data ?? []) as Appareil[];
    if (!appareils.length) return json({ essai: true, appareils: 0, envoyes: 0, erreurs: [] });
    return json({
      essai: true,
      appareils: appareils.length,
      ...(await envoyerAuxAppareils(admin, appareils, n)),
    });
  }

  const jour = aujourdhui();
  let appareils: Appareil[];
  let deja: { user_id: string }[];
  try {
    appareils = await tousLesAppareils(admin);
    // Every reader already served today, page by page (Supabase answers 1,000 rows at most).
    deja = await toutesLesLignes<{ user_id: string }>((de, a) =>
      admin.from('notif_envois').select('user_id').eq('jour', jour).order('user_id').range(de, a),
    );
  } catch (e) {
    return json({ error: (e as Error).message }, 500);
  }
  const servis = new Set(deja.map((d) => d.user_id));

  const parLecteur = new Map<string, Appareil[]>();
  for (const a of appareils) {
    if (servis.has(a.user_id)) continue;
    parLecteur.set(a.user_id, [...(parLecteur.get(a.user_id) ?? []), a]);
  }
  // This call's share: whole readers, until PAR_APPEL devices.
  const choisis: string[] = [];
  let compte = 0;
  for (const [lecteur, siens] of parLecteur) {
    if (choisis.length && compte + siens.length > PAR_APPEL) break;
    choisis.push(lecteur);
    compte += siens.length;
  }
  if (!choisis.length)
    return json({ essai: false, lecteurs: 0, envoyes: 0, restants: 0, erreurs: [] });

  // Claimed in one write: only the readers really written now are served (a
  // second call running at the same time gets the others).
  const { data: pris, error: erreurPris } = await admin
    .from('notif_envois')
    .upsert(
      choisis.map((u) => ({ user_id: u, jour, titre: n.titre, corps: n.corps, lien: n.lien })),
      { onConflict: 'user_id,jour', ignoreDuplicates: true },
    )
    .select('user_id');
  if (erreurPris) return json({ error: erreurPris.message }, 500);
  const lecteurs = ((pris ?? []) as { user_id: string }[]).map((p) => p.user_id);
  const cibles = lecteurs.flatMap((u) => parLecteur.get(u) ?? []);
  const resultat = await envoyerAuxAppareils(admin, cibles, n);
  return json({
    essai: false,
    lecteurs: lecteurs.length,
    restants: parLecteur.size - choisis.length,
    ...resultat,
  });
}
