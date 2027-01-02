import { useEffect, useState } from 'react';
import { useAppRouter } from '@/hooks/useAppRouter';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import { pageAtteinte, pageDuToucher } from '@/utils/pageDemandee';

/** Once per launch: from the month, « Ma bibliothèque » really leads here. */
const CLE_OUVERT = 'lel-mois-ouvert';

/**
 * Store apps only: the app opens on the guided month (app/mois) for somebody who
 * has nothing here yet, and for those who came in through it and are not done.
 * True while that is being worked out: the library stays blank instead of
 * showing for a moment.
 */
export const useMoisDabord = (pret: boolean, vide: boolean, demande: boolean) => {
  const router = useAppRouter();
  const [attente, setAttente] = useState(() => {
    if (!MOIS_POSSIBLE || demande) return false;
    try {
      return !sessionStorage.getItem(CLE_OUVERT);
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!MOIS_POSSIBLE || !attente) return;
    let annule = false;
    void import('@/utils/moisAppli').then(async (mois) => {
      const { lireMois, moisEnCours, noterArrivant, nouveauVenu } = mois;
      // A notification was tapped: its page, and the month another time.
      const demandee = await pageDuToucher();
      if (annule) return;
      if (demandee?.startsWith('/library')) {
        pageAtteinte('/library');
        return setAttente(false);
      }
      if (demandee) return router.replace(demandee);
      const nouveau = nouveauVenu();
      if (nouveau && !pret) return; // Books may still be on their way from the disk.
      sessionStorage.setItem(CLE_OUVERT, '1');
      const e = lireMois();
      if (nouveau && vide) noterArrivant(true);
      if ((nouveau && vide) || (moisEnCours(e) && e.accueil)) router.replace('/mois');
      else setAttente(false);
    });
    return () => {
      annule = true;
    };
  }, [attente, pret, vide, router]);

  return attente;
};
