// Prices as the reader reads them. Stripe gives amounts in the currency's minor
// unit, and the CFA francs have none: 1990 XOF is « 1 990 F CFA », not 19,90
// (Africa prices, owner's choice of 29 Nov 2026).

const SANS_DECIMALE = new Set(['xof', 'xaf']);

export const sansDecimale = (devise: string) => SANS_DECIMALE.has(devise.toLowerCase());

/** A Stripe amount → « 6,99 € », « 5 € », « 1 990 F CFA ». */
export const formatPrix = (montant: number, devise: string, locale = 'fr-FR') => {
  const arrondi = Math.round(montant);
  const zero = sansDecimale(devise);
  const entier = zero || arrondi % 100 === 0;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: devise.toUpperCase(),
    minimumFractionDigits: entier ? 0 : 2,
    maximumFractionDigits: entier ? 0 : 2,
  }).format(zero ? arrondi : arrondi / 100);
};

/**
 * What a day costs, always strictly above the real figure so that « moins de »
 * stays true: « 17 centimes » for euros, « 67 F CFA » for the CFA francs.
 */
export const moinsDeParJour = (montant: number, devise: string, jours: number) => {
  const parJour = Math.floor(montant / jours) + 1;
  return sansDecimale(devise)
    ? formatPrix(parJour, devise)
    : `${parJour} centime${parJour > 1 ? 's' : ''}`;
};
