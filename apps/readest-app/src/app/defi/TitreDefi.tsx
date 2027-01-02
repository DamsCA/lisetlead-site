'use client';

import {
  dernierDepart,
  JOURS_POUR_GAGNER,
  mancheDu,
  moisOffert,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import { useJour } from './useJour';

const dateFr = (jour: string) =>
  new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

/** The round of the day and what it offers: the month of Plus, while it can be won. */
export default function TitreDefi({ initial }: { initial: string }) {
  const jour = useJour(initial);
  const manche = mancheDu(jour);
  const mois = moisOffert(manche) && jour <= dernierDepart(manche);
  return (
    <>
      <p className='text-[13px] font-semibold text-[#e8c06a]'>
        {manche.titre} · {/* One date never breaks in two. */}
        <span className='whitespace-nowrap'>
          {dateFr(manche.debut)} – {dateFr(manche.fin)}
        </span>
      </p>
      {mois ? (
        <>
          <h1 className='mt-1.5 max-w-3xl text-balance font-display text-[1.95rem] font-extrabold leading-[1.08] tracking-[-0.015em] sm:text-5xl'>
            Gagnez 1 mois de Lis et Lead Plus
          </h1>
          <p className='mt-2.5 max-w-2xl text-[15px] leading-relaxed text-[#f3ecdd]/85 sm:text-lg'>
            Lisez ou écoutez {SEUIL_JOUR} minutes par jour, {JOURS_POUR_GAGNER} jours dans le mois.
            Les premiers gagnent aussi un livre.
          </p>
        </>
      ) : (
        <h1 className='mt-1.5 max-w-3xl text-balance font-display text-[1.55rem] font-bold leading-[1.15] sm:text-4xl'>
          Lisez, écoutez, et gagnez un livre conseillé par Kevin Trudeau.
        </h1>
      )}
    </>
  );
}
