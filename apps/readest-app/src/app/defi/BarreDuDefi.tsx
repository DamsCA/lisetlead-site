'use client';

import { useEffect, useState } from 'react';
import BarreAccueil from '@/app/library/components/BarreAccueil';
import { defiGarde } from '@/app/library/hooks/useDefi';
import { vientDeLaBibliotheque } from '@/app/library/utils/vues';
import { isTauriAppPlatform } from '@/services/environment';

/**
 * The library's bar, for those who came from it: the challenge is one of its four
 * places. Somebody who arrives by a link has the page alone.
 */
export default function BarreDuDefi() {
  const [montree, setMontree] = useState(false);
  useEffect(() => setMontree(isTauriAppPlatform() || vientDeLaBibliotheque()), []);
  if (!montree) return null;
  return (
    <>
      <BarreAccueil ici='defi' minutes={defiGarde()?.moi?.minutesAujourdhui} />
      <div aria-hidden='true' style={{ height: 'var(--lel-barre, 96px)' }} />
    </>
  );
}
