import { telechargerLivre } from '@/libs/ouiread/catalogueClient';
import { MOIS, SEANCE_OFFERTE, seance, type VoixMois } from '@/libs/ouiread/mois/mois';
import {
  type Bloc,
  blocsDe,
  lireLivre,
  memeDecoupe,
  type MotEntendu,
  type Unite,
  unitesSeance,
} from '@/libs/ouiread/mois/texte';
import { garderTexte, lireTexte } from './depot';

// The text of a session. The first ships with the app; the others are cut from
// the library's book, fetched once with the reader's account and kept.

/** public/mois/<id>/seance-1.json, written by scripts/mois. */
export interface SeanceOfferte {
  blocs: Bloc[];
  voix: Record<VoixMois, Array<{ duree: number; mots: MotEntendu[] }>>;
}

let offerte: Promise<SeanceOfferte> | null = null;
export const seanceOfferte = () => {
  offerte ??= fetch(`/mois/${MOIS.id}/seance-${SEANCE_OFFERTE}.json`)
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<SeanceOfferte>;
    })
    .catch((e) => {
      offerte = null;
      throw e;
    });
  return offerte;
};

/** Why the text does not come: no account, no Plus, no network, or a book this app cannot cut. */
export type RaisonTexte = 'compte' | 'plus' | 'reseau' | 'livre';

export class TexteAbsent extends Error {
  constructor(readonly raison: RaisonTexte) {
    super(raison);
  }
}

/** The kept copy is fetched again after this: a corrected book reaches everybody. */
const FRAIS_MS = 7 * 24 * 3600 * 1000;

let enCours: Promise<Bloc[][]> | null = null;

const chercherLivre = async (): Promise<Bloc[][]> => {
  const garde = await lireTexte(MOIS.livre);
  const bon = garde && memeDecoupe(garde.livre, MOIS) ? garde : null;
  if (bon && Date.now() - bon.le < FRAIS_MS) return bon.livre;
  const r = await telechargerLivre(MOIS.livre);
  if (r.ok) {
    let livre: Bloc[][] = [];
    try {
      livre = lireLivre(await r.fichier.arrayBuffer());
    } catch {
      // Cut short on the way: treated as a network failure below.
    }
    if (memeDecoupe(livre, MOIS)) {
      await garderTexte({ cle: MOIS.livre, le: Date.now(), livre });
      return livre;
    }
    if (bon) return bon.livre;
    throw new TexteAbsent(livre.length ? 'livre' : 'reseau');
  }
  // An old copy beats no session on a plane, where the sign-in cannot be renewed
  // either; the voice checks the plan itself.
  if (bon && r.raison !== 'plus') return bon.livre;
  throw new TexteAbsent(r.raison === 'connexion' ? 'compte' : r.raison);
};

/** The requests of a session, in order. Throws TexteAbsent. */
export const unitesDe = async (jour: number): Promise<Unite[]> => {
  const s = seance(jour);
  if (!s) throw new TexteAbsent('livre');
  if (jour === SEANCE_OFFERTE) {
    try {
      return unitesSeance((await seanceOfferte()).blocs, s);
    } catch {
      throw new TexteAbsent('reseau');
    }
  }
  enCours ??= chercherLivre().finally(() => (enCours = null));
  return unitesSeance(blocsDe(await enCours, s), s);
};
