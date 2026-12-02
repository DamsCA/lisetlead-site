import { getAPIBaseUrl } from '@/services/environment';
import { hasOurTranslation } from '@/services/tts/ourBooks';
import { isSameLang } from '@/utils/lang';
import { squeeze } from '@/utils/squeeze';

/**
 * Our own French for books we give in English: « It Works » is read in
 * « Ça marche »'s words by every reader (owner's decision, 2 Dec 2026: « fais
 * celui qui me coûte le moins cher »). No AI translation is paid per reader,
 * and every reader gets the same French, so its audio in Claire and Mathieu is
 * made once and shared (api/fishaudio/tts).
 *
 * The page translator (hooks/useTranslator) and the voice's prefetch
 * (useTTSControl) take a paragraph's French from here before any translator;
 * the text is used as it is, without the punctuation polish, so it stays the
 * same for everyone. Paragraphs not in the table go to the reader's translator.
 */

// Source paragraph squeezed -> our translation.
const table = new Map<string, string>();
const loads = new Map<string, Promise<boolean>>();

const fetchTable = async (hash: string, token: string | null | undefined) => {
  if (!token || !(await hasOurTranslation(hash))) return false;
  const res = await fetch(
    `${getAPIBaseUrl()}/fishaudio/traduction?livre=${encodeURIComponent(hash)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) throw new Error(`our translation: HTTP ${res.status}`);
  const { pairs } = (await res.json()) as { pairs?: unknown };
  if (!Array.isArray(pairs)) return false;
  for (const pair of pairs) {
    if (!Array.isArray(pair) || typeof pair[0] !== 'string' || typeof pair[1] !== 'string') {
      continue;
    }
    const key = squeeze(pair[0]);
    if (key && pair[1].trim()) table.set(key, pair[1]);
  }
  return true;
};

/** Fetches our translation of the book, when it has one; once per book and visit. */
export const loadOurTranslation = (
  hash: string | undefined,
  token: string | null | undefined,
): Promise<boolean> => {
  if (!hash) return Promise.resolve(false);
  let load = loads.get(hash);
  if (!load) {
    load = fetchTable(hash, token).catch((err) => {
      console.warn('[translation] our translation unavailable', err);
      loads.delete(hash);
      return false;
    });
    // Not signed in yet: asked again once a token is there.
    void load.then((ok) => {
      if (!ok && !token) loads.delete(hash);
    });
    loads.set(hash, load);
  }
  return load;
};

/** Settles once every table being fetched is in (never fails). */
export const ourTranslationsReady = async (): Promise<void> => {
  await Promise.all(loads.values());
};

/** Our translation of `text` into `targetLang`, if we have one. */
export const ourTranslationOf = (
  text: string | undefined,
  targetLang: string | undefined,
): string | undefined => {
  if (!text || table.size === 0 || !isSameLang(targetLang, 'fr')) return undefined;
  const key = squeeze(text);
  return key ? table.get(key) : undefined;
};

// Tests only.
export const resetOurTranslations = () => {
  table.clear();
  loads.clear();
};
