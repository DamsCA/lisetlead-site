'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ourApiUrl } from '@/services/environment';

// The link at the bottom of each letter (libs/ouiread/lettre.ts) leads here: one
// tap stops the news by e-mail (api/nouvelles/desinscrire). The page itself does
// nothing on opening, so that a mail scanner opening the link changes nothing;
// it only asks the server whether the link is good (GET, which changes nothing)
// and shows the button for a good link alone (audit of 30 Nov 2026).

const Desinscription = () => {
  const params = useSearchParams();
  const u = params?.get('u') ?? '';
  const s = params?.get('s') ?? '';
  const [etat, setEtat] = useState<
    'verification' | 'invalide' | 'attente' | 'envoi' | 'fait' | 'erreur'
  >('verification');

  useEffect(() => {
    if (!u || !s) {
      setEtat('invalide');
      return;
    }
    let annule = false;
    void (async () => {
      try {
        const r = await fetch(
          `/api/nouvelles/desinscrire?u=${encodeURIComponent(u)}&s=${encodeURIComponent(s)}`,
          { cache: 'no-store' },
        );
        const d = (await r.json().catch(() => ({}))) as { valide?: boolean };
        if (!annule) setEtat(r.ok && d.valide ? 'attente' : 'invalide');
      } catch {
        // No answer: the button stays, the server checks the link anyway.
        if (!annule) setEtat('attente');
      }
    })();
    return () => {
      annule = true;
    };
  }, [u, s]);

  const arreter = async () => {
    setEtat('envoi');
    try {
      const r = await fetch(ourApiUrl('/api/nouvelles/desinscrire'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ u, s }),
      });
      setEtat(r.ok ? 'fait' : 'erreur');
    } catch {
      setEtat('erreur');
    }
  };

  return (
    <main className='flex min-h-screen items-center justify-center bg-[#faf6ee] px-5 text-[#101728]'>
      <div className='w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-sm ring-1 ring-[#101728]/5'>
        <p className='text-sm font-bold'>Lis et Lead</p>
        {etat === 'verification' ? (
          <p className='mt-4 text-[15px] text-[#101728]/60'>Un instant…</p>
        ) : etat === 'invalide' ? (
          <>
            <h1 className='mt-4 font-serif text-2xl font-bold'>Ce lien n’est pas valide</h1>
            <p className='mt-3 text-[15px] leading-relaxed text-[#101728]/75'>
              Il est peut-être incomplet. Utilisez le lien en bas de la dernière lettre reçue, ou
              écrivez-nous à contact@lisetlead.com et nous vous retirons de la liste.
            </p>
          </>
        ) : etat === 'fait' ? (
          <>
            <h1 className='mt-4 font-serif text-2xl font-bold'>C’est fait</h1>
            <p className='mt-3 text-[15px] leading-relaxed text-[#101728]/75'>
              Vous ne recevrez plus nos nouvelles par e-mail. Votre compte et vos livres ne changent
              pas.
            </p>
            <a
              href='/library'
              className='mt-6 inline-flex rounded-full bg-[#101728] px-6 py-3 text-sm font-bold text-[#f3ecdd]'
            >
              Ouvrir ma bibliothèque
            </a>
          </>
        ) : (
          <>
            <h1 className='mt-4 font-serif text-2xl font-bold'>Ne plus recevoir les nouvelles ?</h1>
            <p className='mt-3 text-[15px] leading-relaxed text-[#101728]/75'>
              Vous ne recevrez plus nos lettres par e-mail. Votre compte et vos livres restent là.
            </p>
            {etat === 'erreur' && (
              <p className='mt-3 text-sm text-[#b3261e]'>
                Ce lien ne fonctionne pas. Écrivez-nous à contact@lisetlead.com et nous vous
                retirons de la liste.
              </p>
            )}
            <button
              type='button'
              onClick={() => void arreter()}
              disabled={etat === 'envoi' || !u || !s}
              className='mt-6 w-full rounded-full bg-[#101728] px-6 py-3.5 text-sm font-bold text-[#f3ecdd] disabled:opacity-60'
            >
              {etat === 'envoi' ? 'Un instant…' : 'Ne plus recevoir les nouvelles'}
            </button>
          </>
        )}
      </div>
    </main>
  );
};

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Desinscription />
    </Suspense>
  );
}
