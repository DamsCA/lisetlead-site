import { useCallback, useEffect, useState } from 'react';
import { aujourdhui } from '@/libs/ouiread/defi';
import { ourApiUrl } from '@/services/environment';
import { getAccessToken } from '@/utils/access';
import { reprendreInscription } from '@/utils/inscriptionDefi';
import { noterInscription } from '@/utils/rappelAppli';
import type { MoiAuDefi } from '../utils/ligneDuMoment';

// Where the reader is in the reading challenge, for the bar at the bottom of the
// library. The last answer is kept on this device: the next opening shows it at once,
// and nothing moves under the reader's eyes.

const CLE = 'lel-defi-moi';

type Etat = { connecte: boolean; moi: MoiAuDefi | null };

/** What this device knows of it today. */
export const defiGarde = (): Etat | null => {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) || 'null') as (Etat & { jour: string }) | null;
    return d?.jour === aujourdhui() ? { connecte: d.connecte, moi: d.moi } : null;
  } catch {
    return null;
  }
};

const garder = (etat: Etat) => {
  try {
    localStorage.setItem(CLE, JSON.stringify({ ...etat, jour: aujourdhui() }));
  } catch {
    // No storage: asked again next time.
  }
};

/** `etat` is null until this device, or the server, has answered. */
export const useDefi = () => {
  const [etat, setEtat] = useState<Etat | null>(defiGarde);

  const charger = useCallback(async () => {
    const poser = (e: Etat) => {
      garder(e);
      setEtat(e);
    };
    const token = await getAccessToken().catch(() => null);
    if (!token) return poser({ connecte: false, moi: null });
    // Back from making their account: they had tapped « Je m’inscris ».
    await reprendreInscription();
    try {
      const r = await fetch(ourApiUrl('/api/defi/classement'), {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!r.ok) throw new Error(String(r.status));
      const { moi } = (await r.json()) as { moi: MoiAuDefi | null };
      poser({ connecte: true, moi });
      if (typeof moi?.inscrit === 'boolean') void noterInscription(moi.inscrit);
    } catch {
      // Offline: what was known, or a plain invitation.
      setEtat((avant) => (avant?.connecte ? avant : { connecte: true, moi: null }));
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  return { etat, charger };
};
