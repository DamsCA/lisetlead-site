import semver from 'semver';

// The version of the phone app each store offers right now, read from the stores'
// own public pages, so that nothing has to be written down at each release. Served
// at /api/appli/version, read by library/components/MiseAJour.tsx.

export type Boutique = 'android' | 'ios';
export type VersionsAppli = Record<Boutique, string | null>;

// Apple's lookup service (itunes.apple.com/lookup) is no use here: it refuses our
// servers (403), but for a copy it keeps up to 24 hours. The app's page is fresh.
const PAGES: Record<Boutique, string> = {
  android: 'https://play.google.com/store/apps/details?id=com.lisetlead.app&hl=fr&gl=FR',
  ios: 'https://apps.apple.com/fr/app/id6839031055',
};

const valide = (v: unknown) => (typeof v === 'string' && semver.valid(v) ? v : null);

/** The version in the app's App Store page (its history, the latest one first), or null. */
export const lireVersionApple = (page: string) =>
  valide(/"primarySubtitle":"(?:Version )?(\d+\.\d+\.\d+)"/.exec(page)?.[1]);

/** The version in the app's Google Play page (its data block: [[["1.1.5"]]…), or null. */
export const lireVersionGoogle = (page: string) =>
  valide(/\[\[\["(\d+\.\d+\.\d+)"\]\]/.exec(page)?.[1]);

const LIRE: Record<Boutique, (corps: string) => string | null> = {
  android: lireVersionGoogle,
  ios: lireVersionApple,
};

const lire = async (boutique: Boutique) => {
  try {
    const r = await fetch(PAGES[boutique], {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'fr' },
      signal: AbortSignal.timeout(6000),
    });
    return r.ok ? LIRE[boutique](await r.text()) : null;
  } catch {
    return null;
  }
};

const GARDE_MS = 15 * 60_000;
let gardees: { le: number; versions: VersionsAppli } | null = null;

/** Both versions, asked of the stores at most every 15 minutes. A store that does
 * not answer gives null: the app then announces nothing. */
export const versionsAppli = async (maintenant = Date.now()): Promise<VersionsAppli> => {
  if (gardees && maintenant - gardees.le < GARDE_MS) return gardees.versions;
  const [android, ios] = await Promise.all([lire('android'), lire('ios')]);
  const versions = { android, ios };
  if (android && ios) gardees = { le: maintenant, versions };
  return versions;
};
