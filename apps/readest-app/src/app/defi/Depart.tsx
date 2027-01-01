'use client';

import clsx from 'clsx';
import { BoutonInscription } from './BoutonInscription';
import { CartePlus } from './CartePlus';
import { MaCarte } from './MaCarte';
import { CestVous, type Reponse, Visage } from './pieces';

// The week before a round begins (libs/ouiread/defi.ts, DEPARTS): what there is to win,
// one button, and those who are already on the starting line. No points yet.

/** « 1 inscrit » would say the opposite of what it is there for. */
export const ASSEZ_D_INSCRITS = 3;

/**
 * The card and the mascot, as in the stories and on the page of the bio link. The room left
 * for the mascot is a length, not a share: a share is counted on the whole column.
 */
const Lot = () => (
  <div className='relative mx-auto w-full max-w-[21rem] pe-[4.4rem] pt-3'>
    <CartePlus />
    <img
      src='/images/appli/cadeau.webp'
      alt=''
      width={292}
      height={594}
      className='absolute bottom-[-7%] right-0 h-[108%] w-auto drop-shadow-[0_0_7px_rgba(174,191,230,0.6)]'
    />
  </div>
);

const LigneDeDepart = ({ donnees }: { donnees: Reponse }) => {
  const nombre = donnees.inscrits ?? 0;
  const connus = (donnees.depart ?? []).filter((l) => l.pseudo);
  const autres = nombre - connus.length;
  if (nombre < ASSEZ_D_INSCRITS || !connus.length) return null;
  return (
    <div className='mt-9'>
      <h2 className='font-display text-lg font-bold'>Sur la ligne de départ</h2>
      <ul className='mt-3 flex flex-wrap gap-2'>
        {connus.map((l) => (
          <li
            key={l.pseudo}
            className='flex min-h-10 items-center gap-2 rounded-full bg-white/[0.08] py-1 pe-3.5 ps-1 ring-1 ring-white/10'
          >
            <Visage ligne={l} taille='h-8 w-8 text-sm' />
            <span className='text-sm font-semibold [overflow-wrap:anywhere]'>{l.pseudo}</span>
            {l.moi && <CestVous />}
          </li>
        ))}
        {autres > 0 && (
          <li className='flex min-h-10 items-center px-2 text-sm text-[#f3ecdd]/75'>
            et {autres} {autres > 1 ? 'autres' : 'autre'}
          </li>
        )}
      </ul>
    </div>
  );
};

export const Depart = ({
  donnees,
  connecte,
  panne,
  recharger,
}: {
  donnees: Reponse | null;
  /** Null until this device has answered. */
  connecte: boolean | null;
  panne: boolean;
  recharger: () => void;
}) => {
  const moi = donnees?.moi;
  return (
    <>
      <div className='mt-5 grid gap-7 md:grid-cols-[1fr_21rem] md:items-center md:gap-10'>
        <div className={clsx(moi?.inscrit && 'order-last md:order-first')}>
          <Lot />
        </div>
        <aside
          className={clsx(
            'mx-auto w-full max-w-md md:rounded-[2rem] md:bg-[#0b1120]/70 md:p-6 md:ring-1 md:ring-[#e8c06a]/35',
            moi && 'rounded-[2rem] bg-[#0b1120]/70 p-5 ring-1 ring-[#e8c06a]/35',
          )}
        >
          {donnees && moi ? (
            <MaCarte moi={moi} donnees={donnees} recharger={recharger} />
          ) : connecte === false || donnees ? (
            <BoutonInscription connecte={false} />
          ) : panne ? (
            <BoutonInscription connecte onInscrit={recharger} />
          ) : (
            <div className='h-[6.25rem]' aria-busy='true' />
          )}
        </aside>
      </div>
      {donnees && <LigneDeDepart donnees={donnees} />}
    </>
  );
};
