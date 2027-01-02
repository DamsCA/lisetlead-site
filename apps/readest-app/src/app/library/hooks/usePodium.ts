import { useEffect, useState } from 'react';
import { type Bilan, BILAN_VU, bilanFini, chargerBilanEnTete, duMois } from '@/app/defi/bilan';
import { useAuth } from '@/context/AuthContext';

/** The results of the round that just ended: only in the first days of the next one. */
export const useBilanEnTete = () => {
  const { user } = useAuth();
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const compte = user?.id;
  useEffect(() => {
    let fini = false;
    void chargerBilanEnTete().then((b) => {
      if (!fini) setBilan(b);
    });
    return () => {
      fini = true;
    };
  }, [compte]);
  return bilan;
};

/** What the line above the tabs says of them; null once they were seen to the end. */
export const usePodium = () => {
  const bilan = useBilanEnTete();
  const manche = bilan?.manche.id;
  const [fini, setFini] = useState(false);
  useEffect(() => {
    if (!manche) return;
    const relire = () => setFini(bilanFini(manche));
    relire();
    window.addEventListener(BILAN_VU, relire);
    return () => window.removeEventListener(BILAN_VU, relire);
  }, [manche]);
  return bilan && !fini ? { titre: `Le podium ${duMois(bilan)}`, aParticipe: !!bilan.moi } : null;
};
