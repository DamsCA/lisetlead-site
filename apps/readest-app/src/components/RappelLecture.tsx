'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import { isTauriAppPlatform } from '@/services/environment';
import { mesurer } from '@/utils/mesure';
import type { FinADire } from '@/utils/moisRappel';
import { etatRappel, rafraichirRappel, replanifierRappel } from '@/utils/rappelAppli';
import { demanderPage, pageAtteinte, pageDemandee, telephoneInterroge } from '@/utils/pageDemandee';
import { lienDuPush, suivrePush } from '@/utils/pushAppli';
import { RAPPEL_DU_MOIS, RAPPEL_TOUCHE } from '@/utils/rappelNatif';

// Phone apps only: each time the app is opened or comes back to the front, the
// reading reminder's next days are planned again (utils/rappelAppli.ts), and a
// tap on the reminder opens the challenge, or the guided month (app/mois); on one
// we sent (utils/pushAppli.ts), the page it speaks of. A free
// trial stopped in the store is noticed there too: no word about a payment then.
// The end of one that goes on is shown here when the phone may not have said it.

/** An iPhone may say which notification was tapped just after the app is back. */
const SECOND_REGARD_MS = 1500;

export default function RappelLecture() {
  const routeur = useRouter();
  const page = usePathname();
  const [fin, setFin] = useState<FinADire | null>(null);

  useEffect(() => {
    if (!isTauriAppPlatform()) return;
    let minuterie = 0;
    const verifier = async () => {
      // Asked first: the library is waiting for it (useMoisDabord.ts).
      const regard = lienDuPush().then((l) => {
        if (l) demanderPage(l);
        return l;
      });
      telephoneInterroge(regard);
      const lien = await regard;
      if (lien) routeur.push(lien);
      const rappel = await rafraichirRappel();
      if (!rappel && !lien) return;
      mesurer('notif_ouverte');
      if (lien) return;
      const page = MOIS_POSSIBLE ? (await import('@/utils/moisRappel')).pageDuRappel() : '/defi';
      demanderPage(page);
      routeur.push(page);
      // Already on the month's page, nothing would move.
      if (page === '/mois') window.dispatchEvent(new Event(RAPPEL_DU_MOIS));
    };
    const suivreEssai = async () => {
      if (!MOIS_POSSIBLE) return;
      const { relireEssai } = await import('@/utils/moisAppli');
      if (await relireEssai()) await replanifierRappel();
      const { finADire } = await import('@/utils/moisRappel');
      setFin(finADire((await etatRappel()) === 'actives'));
    };
    const auRetour = () => {
      if (document.visibilityState !== 'visible') return;
      void verifier();
      window.clearTimeout(minuterie);
      // By then the store has noted a trial that was just stopped there.
      minuterie = window.setTimeout(() => {
        void verifier();
        void suivreEssai();
        void suivrePush();
      }, SECOND_REGARD_MS);
    };
    // The end of a free trial is announced even while the app is on screen: a tap on
    // it is no return to the front.
    const touche = () => void verifier();
    auRetour();
    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener(RAPPEL_TOUCHE, touche);
    return () => {
      window.clearTimeout(minuterie);
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener(RAPPEL_TOUCHE, touche);
    };
    // The router is stable; once per page is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    pageAtteinte(page);
    // The month opened over the page a tap had asked for: that page, all the same.
    const demandee = pageDemandee();
    if (page === '/mois' && demandee && !demandee.startsWith('/library')) routeur.replace(demandee);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  // The month's page shows it by itself, with the button that stops it.
  const auMois = !!page?.startsWith('/mois');
  useEffect(() => {
    if (auMois) setFin(null);
  }, [auMois]);

  if (!fin || auMois) return null;
  const fermer = async () => {
    setFin(null);
    (await import('@/utils/moisRappel')).noterFinDite();
  };
  return (
    <section
      role='status'
      className='fixed inset-x-4 z-[120] mx-auto max-w-md rounded-3xl bg-[#101728] p-5 text-[#f3ecdd] shadow-[0_24px_60px_-12px_rgba(0,0,0,0.6),inset_0_0_0_1px_rgba(232,192,106,0.4)]'
      style={{ bottom: 'calc(env(safe-area-inset-bottom) + 6.5rem)' }}
    >
      <h2 className='text-balance text-lg font-bold leading-snug'>
        Votre essai se termine le {fin.jour}.
      </h2>
      <p className='mt-1 text-[15px] leading-relaxed text-[#f3ecdd]/85'>{fin.suite}</p>
      <div className='mt-4 flex gap-3'>
        <button
          type='button'
          onClick={() => {
            void fermer();
            routeur.push('/mois');
          }}
          className='min-h-12 flex-1 rounded-full bg-[#e8c06a] px-3 text-[15px] font-bold text-[#101728]'
        >
          Continuer ou arrêter
        </button>
        <button
          type='button'
          onClick={() => void fermer()}
          className='min-h-12 rounded-full px-5 text-[15px] font-semibold shadow-[inset_0_0_0_1.5px_rgba(243,236,221,0.28)]'
        >
          Fermer
        </button>
      </div>
    </section>
  );
}
