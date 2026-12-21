import { getAccessToken, getSubscriptionPlan } from '@/utils/access';
import { CATALOGUE, type LivreCatalogue } from './catalogue';
import { ourApiUrl } from '@/services/environment';

export type StatutLecteur = 'anonyme' | 'gratuit' | 'plus';

/** Who is reading: no account, a free account, or a Plus subscriber. */
export const statutLecteur = async (): Promise<StatutLecteur> => {
  const token = await getAccessToken();
  if (!token) return 'anonyme';
  return getSubscriptionPlan(token) === 'free' ? 'gratuit' : 'plus';
};

export type Telechargement =
  | { ok: true; livre: LivreCatalogue; fichier: File }
  | { ok: false; raison: 'connexion' | 'plus' | 'reseau' };

/** A catalogue book as a File, for Plus readers (the server checks the plan). */
export const telechargerLivre = async (id: string): Promise<Telechargement> => {
  const livre = CATALOGUE.find((l) => l.id === id);
  if (!livre) return { ok: false, raison: 'reseau' };
  const token = await getAccessToken();
  if (!token) return { ok: false, raison: 'connexion' };
  try {
    const reponse = await fetch(ourApiUrl('/api/catalogue'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    if (reponse.status === 401) return { ok: false, raison: 'connexion' };
    if (reponse.status === 402) return { ok: false, raison: 'plus' };
    if (!reponse.ok) return { ok: false, raison: 'reseau' };
    const { url } = (await reponse.json()) as { url?: string };
    if (!url) return { ok: false, raison: 'reseau' };
    const contenu = await fetch(url);
    if (!contenu.ok) return { ok: false, raison: 'reseau' };
    const fichier = new File([await contenu.blob()], `${livre.title}.epub`, {
      type: 'application/epub+zip',
    });
    return { ok: true, livre, fichier };
  } catch {
    return { ok: false, raison: 'reseau' };
  }
};

/** The library books a free reader bought one at a time (api/catalogue GET). */
export const livresAchetes = async (): Promise<Set<string>> => {
  const token = await getAccessToken();
  if (!token) return new Set();
  try {
    const r = await fetch(ourApiUrl('/api/catalogue'), {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    const d = (await r.json().catch(() => ({}))) as { achetes?: unknown };
    return new Set(Array.isArray(d.achetes) ? d.achetes.filter((x) => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
};

export type PrixUnite = { montant: number; devise: string };

/** The price of one book on its own, or null while none is on sale (api/stripe/livre). */
export const prixLivreUnite = async (): Promise<PrixUnite | null> => {
  try {
    const r = await fetch(ourApiUrl('/api/stripe/livre'));
    const d = (await r.json().catch(() => ({}))) as { prix?: PrixUnite | null };
    return r.ok && d.prix && typeof d.prix.montant === 'number' ? d.prix : null;
  } catch {
    return null;
  }
};

/** Opens the Stripe page that sells this one book. Resolves false when it cannot open. */
export const acheterLivre = async (id: string): Promise<boolean> => {
  const token = await getAccessToken();
  if (!token) return false;
  try {
    const r = await fetch(ourApiUrl('/api/stripe/livre'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });
    const { url } = (await r.json().catch(() => ({}))) as { url?: string };
    if (!r.ok || !url) return false;
    window.location.href = url;
    return true;
  } catch {
    return false;
  }
};

/** Where a reader goes when the book is locked: sign-up first, then the Plus offer. */
export const pageDeverrouillage = (statut: StatutLecteur, id: string) =>
  statut === 'anonyme'
    ? `/auth?inscription=1&redirect=${encodeURIComponent(`/library?livre=${id}`)}`
    : '/user';
