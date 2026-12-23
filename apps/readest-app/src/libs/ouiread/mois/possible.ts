// Where the guided month shows: the Google Play and App Store apps, never the
// site. Apart from mois.ts so that the site does not load the month for nothing.

/** `pnpm dev-web` with this set shows the month in a browser, the store imitated. */
export const APERCU = process.env['NEXT_PUBLIC_MOIS_APERCU'] === 'true';

export const MOIS_POSSIBLE =
  APERCU || ['playstore', 'appstore'].includes(process.env['NEXT_PUBLIC_DIST_CHANNEL'] ?? '');
