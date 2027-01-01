// The library is two screens since January 2027 (owner's ask, 1 Jan 2027: « quelque
// chose d'épuré… où l'utilisateur ne se perd pas, et le but principal c'est de
// lire »): « Lire », the book being read and nothing else, where the app opens; and
// « Livres », all of them. The choice lasts as long as the app is open.

import { ensureLibraryFilter } from './continueReading';

export type Vue = 'lire' | 'livres';

const CLE_VUE = 'lel-vue';

/** What the address asks for can only be shown among the books. */
export const veutLesLivres = (params: URLSearchParams | null | undefined) =>
  !!params &&
  (['group', 'q', 'url'].some((p) => !!params.get(p)) ||
    ensureLibraryFilter(params.get('filter')) !== 'all');

/** /library?vue=livres, from the bar at the bottom of /defi; else the last one chosen. */
export const vueDeDepart = (params: URLSearchParams | null | undefined): Vue => {
  const demandee = params?.get('vue');
  if (demandee === 'lire' || demandee === 'livres') return demandee;
  try {
    return sessionStorage.getItem(CLE_VUE) === 'livres' ? 'livres' : 'lire';
  } catch {
    return 'lire';
  }
};

export const garderVue = (vue: Vue) => {
  try {
    sessionStorage.setItem(CLE_VUE, vue);
  } catch {
    // No storage: the next opening is on « Lire ».
  }
};

/** Whether this visitor was in their library before this page: the bar goes with them. */
export const vientDeLaBibliotheque = () => {
  try {
    return sessionStorage.getItem('lastLibraryParams') !== null;
  } catch {
    return false;
  }
};
