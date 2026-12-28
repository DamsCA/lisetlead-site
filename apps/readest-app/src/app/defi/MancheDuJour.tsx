'use client';

import { useEffect, useState } from 'react';
import { aujourdhui, type Manche, mancheDu } from '@/libs/ouiread/defi';

// The round of the day, worked out where the page is read: the phone app ships
// this page as a file built in advance, so a date fixed at build time would go
// stale (21 Dec 2026). The page drawn in advance shows `initiale`.

const dateFr = (jour: string) =>
  new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

export default function MancheDuJour({ initiale }: { initiale: Manche }) {
  const [manche, setManche] = useState(initiale);
  useEffect(() => setManche(mancheDu(aujourdhui())), []);
  return (
    <>
      {manche.titre} · {/* One date never breaks in two. */}
      <span className='whitespace-nowrap'>
        {dateFr(manche.debut)} – {dateFr(manche.fin)}
      </span>
    </>
  );
}
