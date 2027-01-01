import { aujourdhui, debutDeManche } from '@/libs/ouiread/defi';
import { ourApiUrl } from '@/services/environment';
import { getAccessToken } from '@/utils/access';

// The results of a round that is over, as api/defi/bilan gives them, and what this
// browser remembers of them.

export type Lecteur = {
  pseudo: string | null;
  avatar: string | null;
  points: number;
  minutes: number;
  joursLus: number;
  serie: number;
  livres: number;
};
type Texte = { titre: string; texte: string };
export type Bilan = {
  /** The first days after the end: at the top of the library. */
  enTete: boolean;
  manche: { id: string; titre: string; debut: string; fin: string };
  participants: number;
  minutes: number;
  livres: number;
  podium: Array<Lecteur & { rang: number }>;
  gagnants: Array<{ rang: number; pseudo: string | null; avatar: string | null }>;
  lecon: Texte;
  /** What 15 minutes every day were worth, against the first one's points. */
  regularite: { points: number; premier: number };
  moi:
    | (Lecteur & {
        rang: number | null;
        calendrier: number[];
        message: Texte;
        /** The month of Plus they won, open until that day. */
        mois?: { fin: string } | null;
        prix: { titre: string | null; auteur: string | null; livre: string | null } | null;
      })
    | null;
};

/** « de décembre », « d’avril ». */
export const duMois = (bilan: Bilan) => bilan.manche.titre.replace(/^Le défi lecture /, '');

/** /defi?bilan=2026-12 opens the story; &apercu=1&comme=3 are the owner's (api/defi/bilan). */
export const demandeDuBilan = () => {
  const q = new URLSearchParams(window.location.search);
  const manche = q.get('bilan');
  if (!manche) return null;
  const suite = new URLSearchParams({ manche });
  for (const cle of ['apercu', 'comme']) if (q.get(cle)) suite.set(cle, q.get(cle)!);
  return suite.toString();
};

// The library asks from two places, the story and its bubble: one request.
const enMemoire = new Map<string, Promise<Bilan | null>>();

const demander = async (demande: string, token: string | null) => {
  const r = await fetch(ourApiUrl(`/api/defi/bilan${demande ? `?${demande}` : ''}`), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!r.ok) throw new Error(String(r.status));
  const d = (await r.json()) as { ouvert: boolean } & Bilan;
  return d.ouvert ? d : null;
};

export const chargerBilan = async (demande = ''): Promise<Bilan | null> => {
  const token = await getAccessToken().catch(() => null);
  // Another reader signs in, or out: their month is not the last one's.
  const cle = `${token?.slice(-16) ?? ''} ${demande}`;
  const reponse =
    enMemoire.get(cle) ??
    demander(demande, token).catch(() => {
      // Offline, or the server busy: asked again next time.
      enMemoire.delete(cle);
      return null;
    });
  enMemoire.set(cle, reponse);
  return reponse;
};

/** The library: only in the first days of a round, when there is something to tell. */
export const chargerBilanEnTete = async () => {
  if (!debutDeManche(aujourdhui())) return null;
  const bilan = await chargerBilan();
  return bilan?.enTete ? bilan : null;
};

// « 2026-12 »: opened once here; « 2026-12:fini »: seen to the end.
const CLE_VU = 'lel-bilan-vu';
/** Sent when that note changes: the bubble's ring goes out. */
export const BILAN_VU = 'lel-bilan-vu';
/** Sent by the bubble: the story opens. */
export const OUVRIR_BILAN = 'lel-ouvrir-bilan';

const lireVu = () => {
  try {
    return localStorage.getItem(CLE_VU) ?? '';
  } catch {
    return '';
  }
};
export const bilanVu = (manche: string) => lireVu().startsWith(manche);
export const bilanFini = (manche: string) => lireVu() === `${manche}:fini`;
export const marquerBilan = (manche: string, fini = false) => {
  if (!fini && bilanVu(manche)) return;
  try {
    localStorage.setItem(CLE_VU, fini ? `${manche}:fini` : manche);
  } catch {
    // Private browsing: it opens again next time.
  }
  window.dispatchEvent(new Event(BILAN_VU));
};
