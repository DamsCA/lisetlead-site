// Plus at a lower price in Africa (owner's choice, 29 Nov 2026: 1 990 F CFA a
// month or 16 900 F CFA a year where the CFA franc is used, 2,99 € or 25,99 €
// in the rest of Africa; 6,99 € and 59,99 € everywhere else). The reader's
// country is the one Cloudflare sees (cf-ipcountry), checked by the server for
// the price shown AND the price charged.
//
// In Stripe, an Africa price is a price of the same product whose description
// (nickname) says « Afrique », or whose lookup key starts with « afrique ». The
// CFA amounts are that price's currency options (xof, xaf).

export type Zone = 'monde' | 'afrique';

const XOF = ['BJ', 'BF', 'CI', 'GW', 'ML', 'NE', 'SN', 'TG'];
const XAF = ['CM', 'CF', 'TD', 'CG', 'GQ', 'GA'];
// The African states (not Réunion, Mayotte or Saint Helena, which are not).
const AFRIQUE = new Set([
  ...XOF,
  ...XAF,
  'DZ',
  'AO',
  'BW',
  'BI',
  'CV',
  'KM',
  'CD',
  'DJ',
  'EG',
  'ER',
  'SZ',
  'ET',
  'GM',
  'GH',
  'GN',
  'KE',
  'LS',
  'LR',
  'LY',
  'MG',
  'MW',
  'MR',
  'MU',
  'MA',
  'MZ',
  'NA',
  'NG',
  'RW',
  'ST',
  'SC',
  'SL',
  'SO',
  'ZA',
  'SS',
  'SD',
  'TZ',
  'TN',
  'UG',
  'EH',
  'ZM',
  'ZW',
]);

const normal = (pays?: string | null) => (pays ?? '').trim().toUpperCase();

export const zoneDuPays = (pays?: string | null): Zone =>
  AFRIQUE.has(normal(pays)) ? 'afrique' : 'monde';

/** The CFA franc of the country, when it has one: the price is shown and charged in it. */
export const deviseDuPays = (pays?: string | null): 'xof' | 'xaf' | null => {
  const p = normal(pays);
  if (XOF.includes(p)) return 'xof';
  if (XAF.includes(p)) return 'xaf';
  return null;
};

export const zoneDuPrix = (prix: { nickname?: string | null; lookup_key?: string | null }): Zone =>
  /afrique/i.test(prix.nickname ?? '') || /^afrique/i.test(prix.lookup_key ?? '')
    ? 'afrique'
    : 'monde';

// Which allowances a Plus subscriber gets (libs/ouiread/zoneAbonne.ts reads
// the subscription): the zone of the price paid.

/** The Google Play countries with the Africa price (Play Console, 29 Nov 2026). */
export const GOOGLE_AFRIQUE = new Set([
  'CM',
  'CI',
  'SN',
  'ZA',
  'DZ',
  'GH',
  'KE',
  'MA',
  'NG',
  'TZ',
  'EG',
  'ET',
]);

export type Abonnement =
  | { source: 'stripe'; zonePrix: Zone }
  | { source: 'boutique'; plateforme: 'ios' | 'android' }
  | { source: 'aucun' };

/** The decision alone, without the lookups (tested on its own). */
export const zoneDeLAbonnement = (abonnement: Abonnement, pays?: string | null): Zone => {
  switch (abonnement.source) {
    case 'stripe':
      return abonnement.zonePrix;
    case 'boutique':
      if (abonnement.plateforme === 'ios') return zoneDuPays(pays);
      return GOOGLE_AFRIQUE.has((pays ?? '').trim().toUpperCase()) ? 'afrique' : 'monde';
    default:
      return 'monde';
  }
};
