'use client';

import { useEffect, useState } from 'react';
import { aujourdhui } from '@/libs/ouiread/defi';

/**
 * The day, worked out where the page is read: the phone app ships its pages as files
 * built in advance, so a date fixed at build time would go stale (21 Dec 2026). The page
 * drawn in advance shows `initial`.
 */
export const useJour = (initial: string) => {
  const [jour, setJour] = useState(initial);
  useEffect(() => setJour(aujourdhui()), []);
  return jour;
};
