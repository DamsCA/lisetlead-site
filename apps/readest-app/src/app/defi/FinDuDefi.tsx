'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { type Bilan, chargerBilan, demandeDuBilan, marquerBilan } from './bilan';
import BulleBilan from './BulleBilan';

// On /defi, the results of the last round that is over (BilanStory.tsx). The e-mail
// leads to /defi?bilan=2026-12, which opens the story at once.

const BilanStory = dynamic(() => import('./BilanStory'), { ssr: false });

const versLaBibliotheque = () => window.location.assign('/library');

export default function FinDuDefi() {
  const [bilan, setBilan] = useState<Bilan | null>(null);
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    let fini = false;
    const demande = demandeDuBilan();
    void chargerBilan(demande ?? '').then((b) => {
      if (fini || !b) return;
      setBilan(b);
      if (demande) setOuvert(true);
    });
    return () => {
      fini = true;
    };
  }, []);

  const fermer = useCallback(() => {
    setOuvert(false);
    // Reloaded, the page does not open the story again.
    const url = new URL(window.location.href);
    if (!url.searchParams.has('bilan')) return;
    url.searchParams.delete('bilan');
    // As text: Next's own replaceState hands it to a worker, which refuses a URL object.
    window.history.replaceState(window.history.state, '', url.href);
  }, []);

  if (!bilan) return null;
  return (
    <div className='mb-6 max-w-md'>
      <BulleBilan
        bilan={bilan}
        fond='#101728'
        onOuvrir={() => {
          marquerBilan(bilan.manche.id);
          setOuvert(true);
        }}
      />
      {ouvert && (
        <BilanStory
          bilan={bilan}
          onFermer={fermer}
          onLire={versLaBibliotheque}
          onLivre={versLaBibliotheque}
        />
      )}
    </div>
  );
}
