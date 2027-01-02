// The month of Lis et Lead Plus won at the reading challenge, given to every winner at
// once when the round is over (owner's word, 1 Jan 2027: « à la fin »). It is a row of
// store_subscriptions that no store sold: the token hook gives « plus » while it lasts
// (ouiread-boutiques.sql), so it ends by itself, with no card and nothing to undo.
// Whatever asks a store about its purchases, or counts them, leaves it aside (its product).

/** In store_subscriptions, where the stores' own products are « lisetlead.plus.… ». */
export const PRODUIT_GAGNE = 'defi.mois';

/** From a day's start in UTC to its end in the last place on earth (UTC-12). */
const JOUR_PARTOUT = 36 * 3_600_000;

/** The same day a month later, or the last one of a shorter month. */
export const unMoisApres = (jour: string) => {
  const [a, m, j] = jour.split('-').map(Number) as [number, number, number];
  // `m` counts from 1, and so already names the next month for Date.UTC.
  const dernier = new Date(Date.UTC(a, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(a, m, Math.min(j, dernier))).toISOString().slice(0, 10);
};

const debutDuNumero = (manche: string) => `defi:${manche}:`;
/** Every month of a round, by the number of its row (SQL « like »). */
export const numerosDe = (manche: string) => `${debutDuNumero(manche)}%`;

/** The row of a month that begins this day. One per reader and round: the table keeps
 * (platform, original_id) unique, so a second call never gives it twice. */
export const ligneDuMois = (userId: string, manche: string, jour: string) => ({
  user_id: userId,
  // The table knows two stores and no other word: the product says what it is.
  platform: 'android',
  original_id: `${debutDuNumero(manche)}${userId}`,
  product_id: PRODUIT_GAGNE,
  status: 'active',
  expires_at: new Date(Date.parse(`${unMoisApres(jour)}T00:00:00Z`) + JOUR_PARTOUT).toISOString(),
  environment: 'defi',
});

/** The last day of a month won, from its row: « 2027-03-01 ». */
export const dernierJourDuMois = (expiresAt: string) =>
  new Date(Date.parse(expiresAt) - JOUR_PARTOUT).toISOString().slice(0, 10);
