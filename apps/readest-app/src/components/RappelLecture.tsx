'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { isTauriAppPlatform } from '@/services/environment';
import { mesurer } from '@/utils/mesure';
import { activerRappel, etatRappel, rafraichirRappel } from '@/utils/rappelAppli';

// Phone apps only: each time the app is opened or comes back to the front, the
// reading reminder's next days are planned again (utils/rappelAppli.ts), and a
// tap on the reminder opens the challenge.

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
      routeur.push('/defi');
    };
    const auRetour = () => {
      if (document.visibilityState !== 'visible') return;
      void verifier();
      window.clearTimeout(minuterie);
      minuterie = window.setTimeout(() => void verifier(), SECOND_REGARD_MS);
    };
    auRetour();
    window.setTimeout(async () => {
      if ((await etatRappel()) === 'a_proposer') await activerRappel();
    }, 6000);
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
