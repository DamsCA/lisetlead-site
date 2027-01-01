import { ourApiUrl } from '@/services/environment';
import { getAccessToken } from '@/utils/access';
import { mesurer } from '@/utils/mesure';

// The pseudo the other readers see, saved by api/profile, which checks it (3 to 20
// characters, unique, not a reserved name). Asked after the sign-up on the site
// (app/library/components/PseudoDefi) and on the challenge page (app/defi/ChampPseudo).

const ERREURS: Record<string, string> = {
  PSEUDO_TAKEN: 'Ce pseudo est déjà pris. Essayez-en un autre.',
  PSEUDO_INVALID: 'De 3 à 20 caractères : lettres, chiffres, espaces, « . », « _ » ou « - ».',
  PSEUDO_RESERVED: 'Ce pseudo est réservé. Essayez-en un autre.',
};
const PANNE = 'Le pseudo n’a pas pu être enregistré. Réessayez.';

/** Null once it is saved, else what to tell the reader. */
export const enregistrerPseudo = async (pseudo: string): Promise<string | null> => {
  try {
    const token = await getAccessToken();
    const r = await fetch(ourApiUrl('/api/profile'), {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pseudo }),
    });
    const d = (await r.json().catch(() => ({}))) as { error?: string };
    if (!r.ok) return ERREURS[d.error ?? ''] ?? PANNE;
    mesurer('pseudo_choisi');
    return null;
  } catch {
    return PANNE;
  }
};
