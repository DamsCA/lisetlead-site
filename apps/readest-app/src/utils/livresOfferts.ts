import { ourApiUrl } from '@/services/environment';

/** The account whose welcome books are settled: nothing more to ask for it here. */
const CLE_REGLE = 'lel-livres-offerts';
/** The gift given away from the library, until the library has unwrapped it. */
const CLE_A_OUVRIR = 'lel-cadeau-a-ouvrir';

/** The library gives the books itself, on its first sync; /auth is only on the way. */
const donneAilleurs = (page: string) =>
  page === '/' || page.startsWith('/library') || page.startsWith('/auth');

const enCours = new Set<string>();

/** Has the welcome books put on the shelf of an account that did not go by the library. */
export const demanderLivresOfferts = async (compte: string, jeton: string, page: string) => {
  if (donneAilleurs(page) || enCours.has(compte)) return;
  if (localStorage.getItem(CLE_REGLE) === compte) return;
  enCours.add(compte);
  try {
    const r = await fetch(ourApiUrl('/api/livres-offerts'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${jeton}` },
    });
    if (!r.ok) return;
    const { hash } = (await r.json()) as { hash?: string | null };
    if (hash) localStorage.setItem(CLE_A_OUVRIR, JSON.stringify({ compte, hash }));
    localStorage.setItem(CLE_REGLE, compte);
  } catch {
    // Offline: asked again on the next page.
  } finally {
    enCours.delete(compte);
  }
};

/** The gift this account has not unwrapped yet. */
export const cadeauAOuvrir = (compte?: string | null): string | null => {
  try {
    const c = JSON.parse(localStorage.getItem(CLE_A_OUVRIR) ?? 'null') as {
      compte: string;
      hash: string;
    } | null;
    return c && c.compte === compte ? c.hash : null;
  } catch {
    return null;
  }
};

export const oublierCadeauAOuvrir = () => localStorage.removeItem(CLE_A_OUVRIR);
