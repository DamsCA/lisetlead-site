import { getCloudflareContext } from '@opennextjs/cloudflare';
import { CATALOGUE } from '@/libs/ouiread/catalogue';

/**
 * Our books, heard by every reader from one shared recording (owner's decision,
 * 1 Dec 2026: « avoir l'audio complet… ils utilisent tous le même audio… une
 * voix de femme, une voix d'homme… pas besoin de repayer à chaque fois »).
 *
 * A book is ours once its text sits in R2 next to the book: `cadeaux/<name>.txt`
 * for the books given at sign-up (next to cadeaux/<name>.json, which holds its
 * fingerprint), `catalogue/<id>.txt` for the library (its fingerprint is in
 * public/catalogue/liste.json). Adding a book is adding its text
 * (scripts/voix-livres/publier-textes.mjs): no code changes. The texts stay out
 * of this public repository.
 *
 * api/fishaudio/tts reads them to recognize a sentence of one of our books,
 * api/fishaudio/livres to tell the reader which books are ours.
 */

export interface VoiceBucket {
  get: (key: string) => Promise<{ arrayBuffer: () => Promise<ArrayBuffer> } | null>;
  put: (
    key: string,
    value: ArrayBuffer,
    options?: { httpMetadata?: { contentType?: string } },
  ) => Promise<unknown>;
  list?: (options: {
    prefix: string;
    cursor?: string;
  }) => Promise<{ objects: Array<{ key: string }>; truncated: boolean; cursor?: string }>;
}

// The shared memory of the premium voices and the texts of our books, in the
// same private bucket (wrangler.toml, VOICE_CACHE).
export const getVoiceBucket = (): VoiceBucket | undefined => {
  try {
    return (getCloudflareContext().env as { VOICE_CACHE?: VoiceBucket }).VOICE_CACHE;
  } catch {
    return undefined;
  }
};

const TEXT_FOLDERS = ['cadeaux/', 'catalogue/'];
// A text added to R2 is seen within ten minutes, without a deployment.
const RELOAD_MS = 10 * 60 * 1000;

// Letters and digits only, without accents: a sentence is the book's whatever
// its spacing, quotes or apostrophes, which the reader's page may change.
export const squeeze = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');

interface OurBooks {
  // Every book squeezed, joined by '|', which squeeze never leaves in a
  // sentence: a piece of text can never straddle two books.
  text: string;
  hashes: string[];
}

const readText = async (bucket: VoiceBucket, key: string) => {
  const object = await bucket.get(key);
  return object ? new TextDecoder().decode(await object.arrayBuffer()) : null;
};

const listTexts = async (bucket: VoiceBucket, prefix: string): Promise<string[]> => {
  if (!bucket.list) return [];
  const keys: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix, cursor });
    for (const { key } of page.objects) if (key.endsWith('.txt')) keys.push(key);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  return keys;
};

const hashOf = async (bucket: VoiceBucket, textKey: string): Promise<string | null> => {
  if (textKey.startsWith('catalogue/')) {
    return CATALOGUE.find((l) => `catalogue/${l.id}.txt` === textKey)?.hash ?? null;
  }
  const manifest = await readText(bucket, textKey.replace(/\.txt$/, '.json'));
  if (!manifest) return null;
  const hash = (JSON.parse(manifest) as { hash?: unknown }).hash;
  return typeof hash === 'string' ? hash : null;
};

const load = async (bucket: VoiceBucket): Promise<{ books: OurBooks; complete: boolean }> => {
  const keys = (await Promise.all(TEXT_FOLDERS.map((p) => listTexts(bucket, p)))).flat();
  let complete = keys.length > 0;
  const texts: string[] = [];
  const hashes: string[] = [];
  await Promise.all(
    keys.map(async (key) => {
      try {
        const text = await readText(bucket, key);
        if (text) texts.push(squeeze(text));
        else complete = false;
        const hash = await hashOf(bucket, key);
        if (hash) hashes.push(hash);
      } catch {
        complete = false;
      }
    }),
  );
  return { books: { text: texts.filter(Boolean).join('|'), hashes: hashes.sort() }, complete };
};

let cached: { at: number; books: Promise<OurBooks> } | null = null;

export const loadOurBooks = (bucket: VoiceBucket): Promise<OurBooks> => {
  if (cached && Date.now() - cached.at < RELOAD_MS) return cached.books;
  const entry = {
    at: Date.now(),
    books: load(bucket)
      .then(({ books, complete }) => {
        // Not kept when something could not be read: the next request tries again.
        if (!complete && cached === entry) cached = null;
        return books;
      })
      .catch(() => {
        if (cached === entry) cached = null;
        return { text: '', hashes: [] };
      }),
  };
  cached = entry;
  return entry.books;
};

/**
 * Whether `text` is a piece of one of our books: letters and digits only, it
 * appears in a book's text. Unreadable texts or no bucket: no sentence matches.
 */
export const isOurBookText = async (text: string, bucket?: VoiceBucket): Promise<boolean> => {
  const piece = squeeze(text);
  if (!piece || !bucket) return false;
  const { text: books } = await loadOurBooks(bucket);
  return !!books && books.includes(piece);
};
