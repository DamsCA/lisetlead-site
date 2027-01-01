'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useState } from 'react';
import { bilanVu, marquerBilan, OUVRIR_BILAN } from '@/app/defi/bilan';
import { mesurer } from '@/utils/mesure';
import { useBilanEnTete } from '../hooks/usePodium';
import { pseudoEnAttente, tutorielOuvert } from '../utils/tutoriel';

// The end of a round of the reading challenge, in the library (owner's ask, 31 Dec
// 2026: « il faudrait mettre comme une story dans l'application »). In the first days
// of the next round, it opens by itself, once, for those who took part, when nothing
// else is on screen; the line above the tabs (LigneDuMoment) opens it for everybody,
// and /defi keeps its bubble.

const BilanStory = dynamic(() => import('@/app/defi/BilanStory'), { ssr: false });

const occupe = () =>
  tutorielOuvert() ||
  pseudoEnAttente() ||
  !!document.querySelector('[aria-modal="true"], [data-lel-carte-bas]');

export default function BilanDefi({
  onLire,
  onLivre,
}: {
  /** « Lire mes 15 minutes »: the book in progress. */
  onLire: () => void;
  /** « Ouvrir mon livre »: the prize. */
  onLivre: (hash: string) => void;
}) {
  const bilan = useBilanEnTete();
  const [ouvert, setOuvert] = useState(false);
  const manche = bilan?.manche.id;
  const participe = !!bilan?.moi;

  useEffect(() => {
    if (!manche) return;
    const ouvrir = () => {
      marquerBilan(manche);
      setOuvert(true);
    };
    window.addEventListener(OUVRIR_BILAN, ouvrir);
    let minuterie = 0;
    let essais = 0;
    const attendre = () => {
      if (!occupe()) ouvrir();
      else if (++essais < 60) minuterie = window.setTimeout(attendre, 2000);
    };
    if (participe && !bilanVu(manche)) minuterie = window.setTimeout(attendre, 1200);
    return () => {
      window.removeEventListener(OUVRIR_BILAN, ouvrir);
      window.clearTimeout(minuterie);
    };
  }, [manche, participe]);

  const fermer = useCallback(() => setOuvert(false), []);
  const lire = useCallback(() => {
    setOuvert(false);
    onLire();
  }, [onLire]);
  const livre = useCallback(
    (hash: string) => {
      mesurer('bilan_livre');
      setOuvert(false);
      onLivre(hash);
    },
    [onLivre],
  );

  if (!bilan || !ouvert) return null;
  return <BilanStory bilan={bilan} onFermer={fermer} onLire={lire} onLivre={livre} />;
}
