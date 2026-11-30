import { createSupabaseAdminClient } from '@/utils/supabase';
import { envoyerWebPush, lireJwk } from '@/libs/ouiread/webpush';
import { type Notification, SUJET_VAPID } from '@/libs/ouiread/notifications';

// Shared by the notification routes (api/notifications/*). The devices live in
// public.notif_abonnements, the day's sendings in public.notif_envois
// (docker/volumes/db/ouiread/ouiread-notifications.sql).

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export type Appareil = {
  id: number;
  user_id: string;
  type: 'web' | 'expo';
  adresse: string;
  p256dh: string | null;
  auth: string | null;
};

/** The site's VAPID key pair, set by the owner (npx wrangler secret put VAPID_JWK). */
export const cleVapid = () => lireJwk(process.env['VAPID_JWK']);

const EXPO = 'https://exp.host/--/api/v2/push/send';

type Admin = ReturnType<typeof createSupabaseAdminClient>;

/**
 * Sends one notification to these devices, browsers through Web Push and phones
 * through Expo's push service (which hands it to Apple and Google). Devices the
 * services say are gone are deleted.
 */
export const envoyerAuxAppareils = async (admin: Admin, appareils: Appareil[], n: Notification) => {
  const jwk = cleVapid();
  const charge = JSON.stringify(n);
  let envoyes = 0;
  const erreurs: string[] = [];
  const morts: number[] = [];

  const web = appareils.filter((a) => a.type === 'web');
  if (web.length && !jwk) erreurs.push('VAPID_JWK manquante');
  else {
    for (const a of web) {
      const r = await envoyerWebPush(
        { endpoint: a.adresse, p256dh: a.p256dh ?? '', auth: a.auth ?? '' },
        charge,
        jwk!,
        { sujet: SUJET_VAPID },
      );
      if (r.ok) envoyes++;
      else {
        if (r.expire) morts.push(a.id);
        erreurs.push(`web ${new URL(a.adresse).hostname} ${r.statut || 'réseau'}`);
      }
    }
  }

  const expo = appareils.filter((a) => a.type === 'expo');
  for (let i = 0; i < expo.length; i += 100) {
    const lot = expo.slice(i, i + 100);
    const jeton = process.env['EXPO_ACCESS_TOKEN'];
    const r = await fetch(EXPO, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
      },
      body: JSON.stringify(
        lot.map((a) => ({
          to: a.adresse,
          title: n.titre,
          body: n.corps,
          data: { lien: n.lien },
          sound: 'default',
          priority: 'high',
        })),
      ),
    }).catch(() => null);
    if (!r?.ok) {
      erreurs.push(`expo ${r?.status ?? 'réseau'}`);
      continue;
    }
    const d = (await r.json().catch(() => null)) as {
      data?: { status: string; message?: string; details?: { error?: string } }[];
    } | null;
    (d?.data ?? []).forEach((ticket, j) => {
      if (ticket.status === 'ok') {
        envoyes++;
        return;
      }
      if (ticket.details?.error === 'DeviceNotRegistered') morts.push(lot[j]!.id);
      erreurs.push(`expo ${ticket.details?.error ?? ticket.message ?? 'erreur'}`);
    });
  }

  if (morts.length) {
    const { error } = await admin.from('notif_abonnements').delete().in('id', morts);
    if (error) console.error('notif_abonnements:', error.message);
  }
  return { envoyes, erreurs, retires: morts.length };
};

/** Every device, page by page. */
export const tousLesAppareils = async (admin: Admin) => {
  const tous: Appareil[] = [];
  for (let page = 0; page < 20; page++) {
    const { data, error } = await admin
      .from('notif_abonnements')
      .select('id, user_id, type, adresse, p256dh, auth')
      .order('id')
      .range(page * 1000, page * 1000 + 999);
    if (error) throw new Error(error.message);
    tous.push(...((data ?? []) as Appareil[]));
    if (!data || data.length < 1000) break;
  }
  return tous;
};

/** The kind of device a subscription comes from, for /stats. */
export const appareilDe = (navigateur: string) =>
  /iPhone|iPad|iPod/i.test(navigateur)
    ? 'iPhone'
    : /Android/i.test(navigateur)
      ? 'Android'
      : 'ordinateur';
