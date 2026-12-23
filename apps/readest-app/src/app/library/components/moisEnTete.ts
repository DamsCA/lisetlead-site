import dynamic from 'next/dynamic';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';

/** Null on the site, which never loads it: the guided month is for the store apps. */
export const CarteMois = MOIS_POSSIBLE
  ? dynamic(() => import('./CarteMois'), { ssr: false })
  : null;
