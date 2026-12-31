'use client';

import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { type Bilan, BILAN_VU, bilanFini, duMois } from './bilan';
import { MEDAILLES } from './lecteurs';

// The way into the results of the challenge (BilanStory.tsx): a round picture in a
// gold ring, as stories are on Instagram, at the top of the library for a week and on
// /defi. The ring goes out once the story has been seen to the end.

const STYLES = `
.lb-bulle {
  display: flex; width: 100%; align-items: center; gap: 13px; padding: 4px 2px; border-radius: 20px;
  text-align: left; font-family: inherit; color: inherit;
}
.lb-bulle:focus-visible { outline: 3px solid #b8862b; outline-offset: 3px; }
.lb-bulle__anneau {
  position: relative; flex: none; display: flex; width: 66px; height: 66px; padding: 3px; border-radius: 999px;
  background: conic-gradient(from 210deg, #e8c06a, #ff9a3d, #f6d98f, #b8862b, #e8c06a);
}
.lb-bulle--vue .lb-bulle__anneau { background: currentColor; }
.lb-bulle--vue .lb-bulle__anneau::before { content: ''; position: absolute; inset: 0; border-radius: 999px; background: var(--fond); opacity: .72; }
.lb-bulle__image {
  position: relative; flex: 1; display: flex; align-items: flex-end; justify-content: center; gap: 2px; padding-bottom: 15px;
  border-radius: 999px; box-shadow: 0 0 0 3px var(--fond) inset; background: radial-gradient(circle at 50% 30%, #35549f, #101728 72%);
}
.lb-bulle__image i { width: 10px; border-radius: 3px 3px 0 0; }
.lb-bulle__texte { flex: 1; min-width: 0; }
.lb-bulle__texte b { display: block; font-size: 16px; font-weight: 700; line-height: 1.2; }
.lb-bulle__texte span { display: block; margin-top: 2px; font-size: 13px; line-height: 1.3; opacity: .72; }
.lb-bulle__voir {
  flex: none; display: flex; height: 36px; align-items: center; border-radius: 999px; padding: 0 17px;
  background: #e8c06a; color: #101728; font-size: 14px; font-weight: 700;
}
`;

export default function BulleBilan({
  bilan,
  fond,
  onOuvrir,
}: {
  bilan: Bilan;
  /** The colour behind it: the gap between the ring and the picture. */
  fond: string;
  onOuvrir: () => void;
}) {
  const { id } = bilan.manche;
  const [fini, setFini] = useState(() => bilanFini(id));
  useEffect(() => {
    const relire = () => setFini(bilanFini(id));
    relire();
    window.addEventListener(BILAN_VU, relire);
    return () => window.removeEventListener(BILAN_VU, relire);
  }, [id]);

  return (
    <button
      type='button'
      onClick={onOuvrir}
      className={clsx('lb-bulle', fini && 'lb-bulle--vue')}
      style={{ ['--fond' as string]: fond }}
    >
      <style>{STYLES}</style>
      <span className='lb-bulle__anneau' aria-hidden='true'>
        <span className='lb-bulle__image'>
          <i style={{ height: 15, background: MEDAILLES[1] }} />
          <i style={{ height: 23, background: MEDAILLES[0] }} />
          <i style={{ height: 10, background: MEDAILLES[2] }} />
        </span>
      </span>
      <span className='lb-bulle__texte'>
        <b>Le podium {duMois(bilan)}</b>
        <span>{bilan.moi ? 'Et votre mois, jour par jour' : 'Voyez qui a le plus lu'}</span>
      </span>
      <span className='lb-bulle__voir'>Voir</span>
    </button>
  );
}
