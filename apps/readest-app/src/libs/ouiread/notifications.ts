// Lis et Lead's notifications (owner's ask, 30 Nov 2026: bring readers back with
// a notification, on the site first, then in the phone app). One logic on the
// server for both: a device is a row of public.notif_abonnements — a browser's
// Web Push subscription, or the phone app's own token from Google (Android) or
// Apple (iPhone), with no paid service in between — and
// api/notifications/envoyer sends to them (libs/ouiread/pushnatif.ts). Rules agreed with the owner:
//   - asked on a reader's gesture (after a first reading, or on the challenge
//     page), never on arrival;
//   - at most one notification a day per reader (public.notif_envois);
//   - every text is shown to the owner word for word and sent only on his yes.

export type Notification = { titre: string; corps: string; lien: string };

/** The devices one account keeps at most (the most recently seen ones). */
export const APPAREILS_MAX = 5;

export const TITRE_MAX = 60;
export const CORPS_MAX = 180;

/** The test sent to the owner's own devices from /stats. */
export const ESSAI: Notification = {
  titre: 'Lis et Lead',
  corps: 'Essai : les notifications marchent sur cet appareil. Touchez ici pour ouvrir le défi.',
  lien: '/defi',
};

/** The address VAPID gives push services to reach us. */
export const SUJET_VAPID = 'mailto:contact@lisetlead.com';

/** The Android app's Firebase registration token. */
export const JETON_FCM = /^[A-Za-z0-9_:-]{32,4096}$/;

/** The iPhone app's APNs device token, in hex. */
export const JETON_APNS = /^[0-9a-fA-F]{64,200}$/;

/** A notification from a request body, or null. The link stays on our own site. */
export const lireNotification = (corps: unknown): Notification | null => {
  const c = (corps ?? {}) as Record<string, unknown>;
  const titre = typeof c['titre'] === 'string' ? c['titre'].trim() : '';
  const texte = typeof c['corps'] === 'string' ? c['corps'].trim() : '';
  const lien = typeof c['lien'] === 'string' ? c['lien'].trim() : '/library';
  if (!titre || !texte || titre.length > TITRE_MAX || texte.length > CORPS_MAX) return null;
  if (!/^\/(?!\/)[\w\-./?=&%#]*$/.test(lien)) return null;
  return { titre, corps: texte, lien };
};
