'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import { isTauriAppPlatform } from '@/services/environment';
import { mesurer } from '@/utils/mesure';
import { rafraichirRappel } from '@/utils/rappelAppli';

// Phone apps only: each time the app is opened or comes back to the front, the
// reading reminder's next days are planned again (utils/rappelAppli.ts), and a
// tap on the reminder opens the challenge, or the guided month (app/mois).

/** An iPhone may say which notification was tapped just after the app is back. */
const SECOND_REGARD_MS = 1500;

export default function RappelLecture() {
  const routeur = useRouter();

  useEffect(() => {
    if (!isTauriAppPlatform()) return;
    let minuterie = 0;
    const verifier = async () => {
      if (!(await rafraichirRappel())) return;
      mesurer('notif_ouverte');
      const duMois = MOIS_POSSIBLE && (await import('@/utils/moisRappel')).rappelsDuMois();
      routeur.push(duMois ? '/mois' : '/defi');
    };
    const auRetour = () => {
      if (document.visibilityState !== 'visible') return;
      void verifier();
      window.clearTimeout(minuterie);
      minuterie = window.setTimeout(() => void verifier(), SECOND_REGARD_MS);
    };
    auRetour();
    document.addEventListener('visibilitychange', auRetour);
    return () => {
      window.clearTimeout(minuterie);
      document.removeEventListener('visibilitychange', auRetour);
    };
    // The router is stable; once per page is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
