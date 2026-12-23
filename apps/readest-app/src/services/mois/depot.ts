import type { Bloc, MotEntendu } from '@/libs/ouiread/mois/texte';

// What the guided month keeps on the phone: the book's text and the recordings
// of the coming session, so that a session plays without a network. IndexedDB,
// because the Cache API is missing on some phones (iPhone apps). Every failure
// reads as « nothing kept »: the session is then asked of the network again.

export interface Enregistrement {
  cle: string;
  jour: number;
  octets: ArrayBuffer;
  mots: MotEntendu[];
  duree: number;
}

export interface TexteGarde {
  cle: string;
  /** When it was fetched, in ms. */
  le: number;
  livre: Bloc[][];
}

const BASE = 'lel-mois';
const VOIX = 'voix';
const TEXTES = 'textes';

let ouverture: Promise<IDBDatabase> | null = null;
const base = () => {
  ouverture ??= new Promise<IDBDatabase>((oui, non) => {
    const r = indexedDB.open(BASE, 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore(VOIX, { keyPath: 'cle' }).createIndex('jour', 'jour');
      r.result.createObjectStore(TEXTES, { keyPath: 'cle' });
    };
    r.onsuccess = () => {
      // Closed by the system (low storage, a newer page): opened again next time.
      r.result.onclose = () => (ouverture = null);
      r.result.onversionchange = () => {
        r.result.close();
        ouverture = null;
      };
      oui(r.result);
    };
    r.onerror = () => non(r.error);
    r.onblocked = () => non(new Error('blocked'));
  }).catch((e) => {
    ouverture = null;
    throw e;
  });
  return ouverture;
};

const demander = async <T>(
  magasin: string,
  mode: IDBTransactionMode,
  faire: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> => {
  try {
    const db = await base();
    return await new Promise<T>((oui, non) => {
      const t = db.transaction(magasin, mode);
      const r = faire(t.objectStore(magasin));
      t.oncomplete = () => oui(r.result);
      t.onerror = () => non(t.error);
      t.onabort = () => non(t.error);
    });
  } catch {
    return undefined;
  }
};

export const lireVoix = (cle: string) =>
  demander<Enregistrement | undefined>(VOIX, 'readonly', (s) => s.get(cle));
export const aLaVoix = async (cle: string) =>
  !!(await demander<number>(VOIX, 'readonly', (s) => s.count(cle)));
export const garderVoix = (e: Enregistrement) => demander(VOIX, 'readwrite', (s) => s.put(e));

/** Frees the sessions of other days: a session weighs about 8 MB. */
export const oublierVoix = async (garder: (jour: number) => boolean) => {
  const cles = await demander<IDBValidKey[]>(VOIX, 'readonly', (s) => s.getAllKeys());
  for (const cle of cles ?? []) {
    const jour = Number(String(cle).split('/')[0]);
    if (!garder(jour)) await demander(VOIX, 'readwrite', (s) => s.delete(cle));
  }
};

export const lireTexte = (cle: string) =>
  demander<TexteGarde | undefined>(TEXTES, 'readonly', (s) => s.get(cle));
export const garderTexte = (t: TexteGarde) => demander(TEXTES, 'readwrite', (s) => s.put(t));
