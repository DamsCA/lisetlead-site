'use client';

import { useState } from 'react';
import { enregistrerPseudo } from '@/utils/pseudo';

/** The name the others will see, asked on the reader's own card when it is missing. */
export const ChampPseudo = ({ onChoisi }: { onChoisi: () => void }) => {
  const [pseudo, setPseudo] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const valide = pseudo.trim().length >= 3;

  const garder = async () => {
    setEnvoi(true);
    const refus = await enregistrerPseudo(pseudo);
    setMessage(refus);
    setEnvoi(false);
    if (!refus) onChoisi();
  };

  return (
    <form
      className='mt-4'
      onSubmit={(e) => {
        e.preventDefault();
        if (valide && !envoi) void garder();
      }}
    >
      <label htmlFor='lel-defi-pseudo' className='text-sm font-semibold'>
        Votre pseudo dans le classement
      </label>
      <div className='mt-2 flex gap-2'>
        <input
          id='lel-defi-pseudo'
          value={pseudo}
          onChange={(e) => setPseudo(e.target.value)}
          maxLength={20}
          autoComplete='nickname'
          autoCapitalize='off'
          spellCheck={false}
          placeholder='De 3 à 20 caractères'
          className='h-12 w-0 min-w-0 flex-1 rounded-2xl border border-[#e8c06a]/55 bg-white/[0.08] px-4 text-base font-semibold text-white outline-none placeholder:font-normal placeholder:text-[#f3ecdd]/45 focus:border-[#e8c06a]'
        />
        <button
          type='submit'
          disabled={!valide || envoi}
          className='h-12 shrink-0 rounded-2xl bg-[#f3ecdd] px-5 text-sm font-bold text-[#101728] disabled:opacity-45'
        >
          {envoi ? '…' : 'Garder'}
        </button>
      </div>
      {message && (
        <p role='alert' className='mt-2 text-sm text-[#f2b8b5]'>
          {message}
        </p>
      )}
    </form>
  );
};
