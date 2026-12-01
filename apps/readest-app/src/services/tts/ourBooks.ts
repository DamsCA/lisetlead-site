import { getAPIBaseUrl } from '@/services/environment';

// Our books, whose audio is made once for every reader in Claire and Mathieu
// (api/fishaudio/livres, owner's decision of 1 Dec 2026). Asked once per visit;
// a failure answers "not ours" and is asked again next time.
let ours: Promise<Set<string>> | null = null;

const load = (): Promise<Set<string>> =>
  fetch(`${getAPIBaseUrl()}/fishaudio/livres`)
    .then((res) => {
      if (!res.ok) throw new Error(`our books: HTTP ${res.status}`);
      return res.json() as Promise<{ hashes?: unknown }>;
    })
    .then(({ hashes }) => {
      const list = Array.isArray(hashes) ? hashes : [];
      return new Set(list.filter((h): h is string => typeof h === 'string'));
    })
    .catch(() => {
      ours = null;
      return new Set<string>();
    });

export const isOurBook = async (hash: string | undefined): Promise<boolean> => {
  if (!hash) return false;
  ours ??= load();
  return (await ours).has(hash);
};
