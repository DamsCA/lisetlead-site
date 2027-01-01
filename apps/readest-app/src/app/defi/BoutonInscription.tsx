'use client';

import { useState } from 'react';
import { COMPTE_POUR_LE_DEFI, inscrireAuDefi, noterDemande } from '@/utils/inscriptionDefi';

const OR =
  'flex h-14 w-full items-center justify-center rounded-full bg-[#e8c06a] text-[17px] font-bold text-[#101728] shadow-[0_14px_34px_-14px_rgba(232,192,106,0.85)] transition-transform hover:bg-[#f0cd80] active:scale-[0.98] disabled:opacity-60';

/** One tap when the reader is signed in; else the account first (utils/inscriptionDefi). */
export const BoutonInscription = ({
  connecte,
  onInscrit,
}: {
  connecte: boolean;
  onInscrit?: () => void;
}) => {
  const [envoi, setEnvoi] = useState(false);
  const [panne, setPanne] = useState(false);

  const inscrire = async () => {
    setEnvoi(true);
    const fait = await inscrireAuDefi();
    setPanne(!fait);
    setEnvoi(false);
    if (fait) onInscrit?.();
  };

  return (
    <>
      {connecte ? (
        <button type='button' disabled={envoi} onClick={() => void inscrire()} className={OR}>
          {envoi ? 'Un instant…' : 'Je m’inscris'}
        </button>
      ) : (
        <a
          href={COMPTE_POUR_LE_DEFI}
          onClick={noterDemande}
          data-lel='defi_inscription'
          className={OR}
        >
          Je m’inscris
        </a>
      )}
      <p
        className='mt-3 text-balance text-center text-sm leading-snug text-[#f3ecdd]/75'
        role={panne ? 'alert' : undefined}
      >
        {panne
          ? 'L’inscription n’a pas pu être enregistrée. Réessayez.'
          : connecte
            ? 'Inscription gratuite, sans carte bancaire.'
            : 'Inscription gratuite, sans carte bancaire. Et vos 3 livres offerts arrivent avec.'}
      </p>
    </>
  );
};
