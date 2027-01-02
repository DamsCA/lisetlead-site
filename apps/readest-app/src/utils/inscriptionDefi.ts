import { aujourdhui, mancheDu } from '@/libs/ouiread/defi';
import { ourApiUrl } from '@/services/environment';
import { getAccessToken } from '@/utils/access';
import { noterInscription } from '@/utils/rappelAppli';

// « Je m’inscris » (api/defi/inscription): one tap for a reader who is signed in.
// Somebody who is not makes their account first. What they asked for is kept meanwhile
// on this device, and they are signed up as soon as they are back, on the challenge page
// or in their library.

const CLE = 'lel-defi-inscription';
const DUREE_MS = 24 * 60 * 60_000;

export const COMPTE_POUR_LE_DEFI = '/auth?inscription=1&redirect=/defi';

export const noterDemande = () => {
  try {
    const manche = mancheDu(aujourdhui()).id;
    localStorage.setItem(CLE, JSON.stringify({ manche, le: Date.now() }));
  } catch {
    // No storage: they tap the button again once signed in.
  }
};

const demandeEnAttente = () => {
  try {
    const d = JSON.parse(localStorage.getItem(CLE) || 'null') as {
      manche?: string;
      le?: number;
    } | null;
    return d?.manche === mancheDu(aujourdhui()).id && Date.now() - Number(d.le) < DUREE_MS;
  } catch {
    return false;
  }
};

/** True once the reader is signed up. */
export const inscrireAuDefi = async (): Promise<boolean> => {
  try {
    const token = await getAccessToken();
    if (!token) return false;
    const r = await fetch(ourApiUrl('/api/defi/inscription'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return false;
    localStorage.removeItem(CLE);
    void noterInscription(true);
    return true;
  } catch {
    return false;
  }
};

/** Back from making their account: what they had tapped is done. */
export const reprendreInscription = async () => demandeEnAttente() && (await inscrireAuDefi());
