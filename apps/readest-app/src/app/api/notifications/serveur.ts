import { createSupabaseAdminClient } from '@/utils/supabase';
import { envoyerWebPush, lireJwk } from '@/libs/ouiread/webpush';
import {
  accesFcmPour,
  envoyerApns,
  envoyerFcm,
  lireCleApns,
  lireCompteFcm,
} from '@/libs/ouiread/pushnatif';
import { type Notification, SUJET_VAPID } from '@/libs/ouiread/notifications';

// Shared by the notification routes (api/notifications/*). The devices live in
// public.notif_abonnements, the day's sendings in public.notif_envois
// (docker/volumes/db/ouiread/ouiread-notifications.sql).

export const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export type Appareil = {
  id: number;
  user_id: string;
  type: 'web' | 'fcm' | 'apns';
  adresse: string;
  p256dh: string | null;
  auth: string | null;
};

/** The site's VAPID key pair, set by the owner (npx wrangler secret put VAPID_JWK). */
export const cleVapid = () => lireJwk(process.env['VAPID_JWK']);

type Admin = ReturnType<typeof createSupabaseAdminClient>;

/**
 * Sends one notification to these devices: browsers through Web Push, the phone
 * app straight through Google (Android) and Apple (iPhone), libs/ouiread/pushnatif.ts.
 * Devices the services say are gone are deleted.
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

  const android = appareils.filter((a) => a.type === 'fcm');
  if (android.length) {
    const compte = lireCompteFcm(process.env['FCM_COMPTE']);
    const acces = compte ? await accesFcmPour(compte) : null;
    if (!compte) erreurs.push('FCM_COMPTE manquante');
    else if (!acces) erreurs.push('fcm accès refusé');
    else {
      for (const a of android) {
        const r = await envoyerFcm(compte, acces, a.adresse, n);
        if (r.ok) envoyes++;
        else {
          if (r.expire) morts.push(a.id);
          erreurs.push(`android ${r.raison ?? r.statut}`);
        }
      }
    }
  }

  const iphone = appareils.filter((a) => a.type === 'apns');
  if (iphone.length) {
    const cle = lireCleApns(
      process.env['APNS_P8'],
      process.env['APNS_CLE_ID'],
      process.env['APPLE_TEAM_ID'],
    );
    if (!cle) erreurs.push('APNS_P8 ou APNS_CLE_ID manquante');
    else {
      for (const a of iphone) {
        const r = await envoyerApns(cle, a.adresse, n).catch(() => null);
        if (r?.ok) envoyes++;
        else {
          if (r?.expire) morts.push(a.id);
          erreurs.push(`iphone ${r?.raison || r?.statut || 'erreur'}`);
        }
      }
    }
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
