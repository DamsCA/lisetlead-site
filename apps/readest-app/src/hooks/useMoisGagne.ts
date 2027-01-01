import { useEffect, useState } from 'react';
import { ourApiUrl } from '@/services/environment';

/** The last day of the month of Plus won at the reading challenge, when it is all the
 * Plus this reader has (api/defi/bilan/mois); null otherwise, and until it is known. */
export const useMoisGagne = (token: string | null, plus: boolean) => {
  const [fin, setFin] = useState<string | null>(null);
  useEffect(() => {
    setFin(null);
    if (!token || !plus) return;
    let fini = false;
    fetch(ourApiUrl('/api/defi/bilan/mois'), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { fin?: string | null } | null) => {
        if (!fini) setFin(d?.fin ?? null);
      })
      // Offline: the page stays as it is for every subscriber.
      .catch(() => {});
    return () => {
      fini = true;
    };
  }, [token, plus]);
  return fin;
};
