import semver from 'semver';

// The version of the phone app each store offers right now, read from the stores'
// own public pages, so that nothing has to be written down at each release. Served
// at /api/appli/version, read by library/components/MiseAJour.tsx.

export type Boutique = 'android' | 'ios';
export type VersionsAppli = Record<Boutique, string | null>;

const GARDE_MS = 15 * 60_000;

// Apple's servers keep an answer for 24 hours under its address (« Cache-Control:
// max-age=86400 »): `t`, which Apple ignores, gives a new address every 15 minutes.
const adresse = (boutique: Boutique, maintenant: number) =>
  boutique === 'android'
    ? 'https://play.google.com/store/apps/details?id=com.lisetlead.app&hl=fr&gl=FR'
    : `https://itunes.apple.com/lookup?id=6839031055&country=fr&t=${Math.floor(maintenant / GARDE_MS)}`;

const valide = (v: unknown) => (typeof v === 'string' && semver.valid(v) ? v : null);

/** The version in Apple's lookup answer, or null. */
export const lireVersionApple = (corps: string) => {
  try {
    const { results } = JSON.parse(corps) as { results?: { version?: unknown }[] };
    return valide(results?.[0]?.version);
  } catch {
    return null;
  }
};

/** The version in the app's Google Play page (its data block: [[["1.1.5"]]…), or null. */
export const lireVersionGoogle = (page: string) =>
  valide(/\[\[\["(\d+\.\d+\.\d+)"\]\]/.exec(page)?.[1]);

const LIRE: Record<Boutique, (corps: string) => string | null> = {
  android: lireVersionGoogle,
  ios: lireVersionApple,
};

const lire = async (boutique: Boutique, maintenant: number) => {
  try {
    const r = await fetch(adresse(boutique, maintenant), {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'fr' },
      signal: AbortSignal.timeout(6000),
    });
    return r.ok ? LIRE[boutique](await r.text()) : null;
  } catch {
    return null;
  }
};

let gardees: { le: number; versions: VersionsAppli } | null = null;

/** Both versions, asked of the stores at most every 15 minutes. A store that does
 * not answer gives null: the app then announces nothing. */
export const versionsAppli = async (maintenant = Date.now()): Promise<VersionsAppli> => {
  if (gardees && maintenant - gardees.le < GARDE_MS) return gardees.versions;
  const [android, ios] = await Promise.all([lire('android', maintenant), lire('ios', maintenant)]);
  const versions = { android, ios };
  if (android && ios) gardees = { le: maintenant, versions };
  return versions;
};
