// The rules of the Google Play card (library/components/AppliAndroid.tsx), kept
// apart from it so they can be tested without the account machinery.

export const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.lisetlead.app';

export const CLE_APPLI_ANDROID = 'lel-appli-android';

const PAUSE_MS = 7 * 86_400_000;
const REFUS_MAX = 2;

/** What the reader did with the card: installed, or put it off n times, last at le. */
export type EtatAppliAndroid = { fini?: boolean; n?: number; le?: number };

/** An Android phone or tablet, in any browser (TikTok's included). */
export const surAndroid = (ua: string) => /Android/i.test(ua) && !/iPhone|iPad|iPod/i.test(ua);

/** Whether the card may still be offered: not installed, put off less than twice, not this week. */
export const aProposer = (etat: EtatAppliAndroid, maintenant: number) =>
  !etat.fini && (etat.n ?? 0) < REFUS_MAX && maintenant - (etat.le ?? 0) >= PAUSE_MS;
