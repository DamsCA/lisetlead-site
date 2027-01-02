import { useEffect, useState } from 'react';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import type { TuileMois } from '../utils/tuileMois';

/** The guided month of the store apps (utils/tuileMois.ts); always null on the site. */
export const useTuileMois = (): TuileMois | null => {
  const [tuile, setTuile] = useState<TuileMois | null>(null);
  useEffect(() => {
    if (!MOIS_POSSIBLE) return;
    let fini = false;
    let oublier = () => {};
    void Promise.all([import('../utils/tuileMois'), import('@/utils/moisAppli')]).then(
      ([{ lireTuileMois }, { MOIS_CHANGE }]) => {
        if (fini) return;
        const relire = () => setTuile(lireTuileMois());
        relire();
        window.addEventListener(MOIS_CHANGE, relire);
        oublier = () => window.removeEventListener(MOIS_CHANGE, relire);
      },
    );
    return () => {
      fini = true;
      oublier();
    };
  }, []);
  return tuile;
};
