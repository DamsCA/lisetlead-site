'use client';

import { useEffect, useState } from 'react';
import { LuPlay } from 'react-icons/lu';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useAuth } from '@/context/AuthContext';
import { MOIS, NB_SEANCES, SEANCE_OFFERTE, seance } from '@/libs/ouiread/mois/mois';
import { commence, nbFaits, prochaine } from '@/libs/ouiread/mois/progression';
import { estPlus, lireMois, MOIS_CHANGE } from '@/utils/moisAppli';

// The guided month at the top of the library, in the store apps: where the reader
// is in it, or what it is. Loaded only there (Bookshelf, LibraryEmptyState).

const CarteMois = () => {
  const router = useAppRouter();
  const { token } = useAuth();
  const [etat, setEtat] = useState(lireMois);

  useEffect(() => {
    const relire = () => setEtat(lireMois());
    window.addEventListener(MOIS_CHANGE, relire);
    return () => window.removeEventListener(MOIS_CHANGE, relire);
  }, []);

  if (etat && nbFaits(etat) >= NB_SEANCES) return null;
  const jour = (etat && prochaine(etat)) ?? SEANCE_OFFERTE;
  const s = seance(jour)!;
  const parti = !!etat && commence(etat);
  const ouverte = jour === SEANCE_OFFERTE || estPlus(token);

  return (
    <button
      type='button'
      onClick={() => router.push('/mois')}
      className='mx-4 mb-1 mt-3 flex w-[calc(100%-2rem)] items-center gap-4 rounded-2xl bg-[#101728] p-3 pe-4 text-left text-[#f3ecdd] sm:mx-5 sm:w-[calc(100%-2.5rem)]'
    >
      <img
        src={MOIS.couverture}
        alt=''
        width={560}
        height={896}
        className='w-12 shrink-0 rounded-[3px_7px_7px_3px]'
      />
      <span className='min-w-0 flex-1'>
        <span className='block text-[13px] font-semibold text-[#e8c06a]'>
          {parti ? `Séance ${jour} sur ${NB_SEANCES}` : 'Un livre en 30 séances'}
        </span>
        <span className='mt-0.5 block text-[15px] font-bold leading-snug'>
          {parti ? s.titre : MOIS.titre}
        </span>
        <span className='mt-0.5 block text-[13px] leading-snug text-[#f3ecdd]/75'>
          {!parti
            ? 'Moins de dix minutes par jour. La première est offerte.'
            : ouverte
              ? `${s.minutes} minutes`
              : 'Ouvrir la suite'}
        </span>
      </span>
      <span className='flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#e8c06a] text-[#101728]'>
        <LuPlay aria-hidden className='ms-0.5 h-5 w-5' fill='currentColor' />
      </span>
    </button>
  );
};

export default CarteMois;
