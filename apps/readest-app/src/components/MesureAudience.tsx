'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { mesurer } from '@/utils/mesure';

// Counts each page shown on the web reader (utils/mesure.ts). The figures are
// on /stats, which is not counted itself.
export default function MesureAudience() {
  const chemin = usePathname();
  useEffect(() => {
    // The page is drawn: leaving it now is not « left a white page » (utils/sondePage.ts).
    window.__lelVue = true;
    // Counted already by the window of the home page (libs/ouiread/fenetreAccueil.ts).
    const comptee = window.__lelVueEnvoyee;
    window.__lelVueEnvoyee = false;
    if (comptee || !chemin || chemin.startsWith('/stats')) return;
    mesurer('vue');
  }, [chemin]);
  return null;
}
