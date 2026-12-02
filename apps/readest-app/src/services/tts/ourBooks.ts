import { getAPIBaseUrl } from '@/services/environment';

// Our books, whose audio is made once for every reader in Claire and Mathieu
// (api/fishaudio/livres, owner's decision of 1 Dec 2026). Asked once per visit;
// a failure answers "not ours" and is asked again next time.
interface Ours {
  books: Set<string>;
  // Books we give in English whose French is ours too (api/fishaudio/traduction).
  translated: Set<string>;
}

let ours: Promise<Ours> | null = null;

const strings = (list: unknown): Set<string> =>
  new Set((Array.isArray(list) ? list : []).filter((h): h is string => typeof h === 'string'));

const load = (): Promise<Ours> =>
  fetch(`${getAPIBaseUrl()}/fishaudio/livres`)
    .then((res) => {
      if (!res.ok) throw new Error(`our books: HTTP ${res.status}`);
      return res.json() as Promise<{ hashes?: unknown; traduits?: unknown }>;
    })
    .then(({ hashes, traduits }) => ({ books: strings(hashes), translated: strings(traduits) }))
    .catch(() => {
      ours = null;
      return { books: new Set<string>(), translated: new Set<string>() };
    });

export const isOurBook = async (hash: string | undefined): Promise<boolean> => {
  if (!hash) return false;
  ours ??= load();
  return (await ours).books.has(hash);
};

export const hasOurTranslation = async (hash: string | undefined): Promise<boolean> => {
  if (!hash) return false;
  ours ??= load();
  return (await ours).translated.has(hash);
};
