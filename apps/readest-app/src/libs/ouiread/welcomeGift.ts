import { createSupabaseAdminClient } from '@/utils/supabase';
import { r2Storage } from '@/utils/r2';

/**
 * The books offered to every new Ouiread account:
 * - « It Works », R. H. Jarrett's English text of 1926 (public domain), written by
 *   ouiread-it-works/publier-cadeau.mjs. It comes first: it is the book the
 *   library unwraps and opens, so the reader's tour shows an English book
 *   turning French (owner's ask, 29 Nov 2026: « dans l'onboarding, il faut
 *   vraiment que tu mettes un livre anglais qu'on traduit en français »);
 * - « Ça marche », the French translation of R. H. Jarrett's « It Works »
 *   (1926, public domain), written by ouiread-ca-marche/publier-cadeau.mjs;
 * - « La formule de Kevin Trudeau », our French guide (6 ingredients out of 45),
 *   written by ktaffilliate/guide_fr/fabriquer_guide_epub.py (owner's decision,
 *   25 Nov 2026: « C'est avec la liseuse qu'il y a Ça marche et notre guide »).
 *
 * Their files sit in the private bucket under `cadeaux/`, each next to a small
 * JSON that describes them: cadeaux/<name>.epub, cadeaux/<name>-cover.png,
 * cadeaux/<name>.json.
 *
 * On a reader's first pull of an empty library, the server copies the files
 * into the reader's own folder, adds the `files` and `books` rows the client
 * expects, and marks the gift as given (`plans.welcome_gift_at`), so it comes
 * once per account, whatever the number of devices. An account made away from the
 * library (the guided month, the challenge) gets them there and then, without waiting
 * for it: giveBooksToNewAccount below (1 Jan 2027). The first book is the one
 * the library unwraps; if an extra book fails, the first one is still given.
 */
const GIFT_PREFIXES = ['cadeaux/it-works', 'cadeaux/ca-marche', 'cadeaux/guide-formule'];

interface GiftManifest {
  hash: string;
  title: string;
  sourceTitle: string;
  author: string;
  format: string;
  fileName: string;
  fileSize: number;
  coverHash: string;
  coverSize: number;
}

const claimGift = async (userId: string): Promise<boolean> => {
  const admin = createSupabaseAdminClient();
  const now = new Date().toISOString();
  // Only one request per account gets past this update.
  const { data, error } = await admin
    .from('plans')
    .update({ welcome_gift_at: now })
    .eq('id', userId)
    .is('welcome_gift_at', null)
    .select('id');
  if (error) {
    console.error('Welcome gift: claim failed', error);
    return false;
  }
  if (data && data.length > 0) return true;

  // No row was updated: either the gift was already given, or the account
  // predates the trigger that creates its plans row.
  const { data: row } = await admin.from('plans').select('id').eq('id', userId).maybeSingle();
  if (row) return false;
  const { error: insertError } = await admin
    .from('plans')
    .insert({ id: userId, welcome_gift_at: now });
  return !insertError;
};

const releaseGift = async (userId: string) => {
  const admin = createSupabaseAdminClient();
  await admin.from('plans').update({ welcome_gift_at: null }).eq('id', userId);
};

const readManifest = async (bucket: string, prefix: string): Promise<GiftManifest> => {
  const response = await r2Storage
    .getR2Client()
    .fetch(`${r2Storage.getR2Url()}/${bucket}/${prefix}.json`);
  if (!response.ok) throw new Error(`${prefix} manifest: HTTP ${response.status}`);
  return (await response.json()) as GiftManifest;
};

/**
 * Puts one of our books in a reader's library: its files copied into their own
 * folder, then the `files` and `books` rows the client expects. Used for the
 * welcome books, and for the prizes of the reading challenge
 * (api/defi/bilan/livres).
 */
export const copyGift = async (
  userId: string,
  bucket: string,
  prefix: string,
  now: string,
): Promise<string> => {
  const gift = await readManifest(bucket, prefix);

  const folder = `${userId}/Readest/Books/${gift.hash}`;
  const bookKey = `${folder}/${gift.fileName}`;
  const coverKey = `${folder}/cover.png`;
  const copies: Array<[string, string]> = [
    [`${prefix}.epub`, bookKey],
    [`${prefix}-cover.png`, coverKey],
  ];
  for (const [source, destination] of copies) {
    const response = await r2Storage.copyObject(bucket, source, destination);
    if (!response.ok) throw new Error(`copy ${source}: HTTP ${response.status}`);
  }

  const admin = createSupabaseAdminClient();
  const { error: filesError } = await admin.from('files').insert([
    {
      user_id: userId,
      book_hash: gift.hash,
      file_key: bookKey,
      file_size: gift.fileSize,
    },
    {
      user_id: userId,
      book_hash: gift.hash,
      file_key: coverKey,
      file_size: gift.coverSize,
    },
  ]);
  if (filesError) throw filesError;

  const { error: bookError } = await admin.from('books').upsert(
    {
      user_id: userId,
      book_hash: gift.hash,
      format: gift.format,
      title: gift.title,
      source_title: gift.sourceTitle,
      author: gift.author,
      cover_hash: gift.coverHash,
      created_at: now,
      updated_at: now,
      uploaded_at: now,
    },
    { onConflict: 'user_id,book_hash' },
  );
  if (bookError) throw bookError;
  return gift.hash;
};

/**
 * Gives the welcome books to this account if it never had them. Returns the
 * first book's hash when given now (the library then plays the gift's
 * unwrapping, app/library/components/WelcomeGift.tsx), null otherwise.
 */
export const giveWelcomeGift = async (userId: string): Promise<string | null> => {
  const bucket = process.env['R2_BUCKET_NAME'];
  if (!bucket || process.env['OUIREAD_WELCOME_GIFT'] === 'off') return null;
  if (!(await claimGift(userId))) return null;

  const [first, ...extras] = GIFT_PREFIXES;
  const now = new Date().toISOString();
  let firstHash: string;
  try {
    firstHash = await copyGift(userId, bucket, first!, now);
  } catch (error) {
    console.error('Welcome gift failed', error);
    await releaseGift(userId);
    return null;
  }
  for (const prefix of extras) {
    try {
      await copyGift(userId, bucket, prefix, now);
    } catch (error) {
      console.error(`Welcome gift: extra book ${prefix} failed`, error);
    }
  }
  return firstHash;
};

/** The rows of this account's shelf, removed books included; null when unknown. */
const countBooks = async (userId: string): Promise<number | null> => {
  const { count, error } = await createSupabaseAdminClient()
    .from('books')
    .select('book_hash', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (error) console.error('Welcome gift: shelf not read', error);
  return error ? null : (count ?? 0);
};

const readGiftTime = async (userId: string): Promise<string | null> => {
  const { data } = await createSupabaseAdminClient()
    .from('plans')
    .select('welcome_gift_at')
    .eq('id', userId)
    .maybeSingle();
  return (data as { welcome_gift_at: string | null } | null)?.welcome_gift_at ?? null;
};

/**
 * The welcome books, for an account that has not opened the library: same rule as the
 * library's first pull (an empty shelf, once per account). `settled` is false when it
 * has to be asked again: the shelf could not be read, or the copy failed.
 */
export const giveBooksToNewAccount = async (
  userId: string,
): Promise<{ hash: string | null; settled: boolean }> => {
  const count = await countBooks(userId);
  if (count === null) return { hash: null, settled: false };
  if (count > 0) return { hash: null, settled: true };
  const hash = await giveWelcomeGift(userId);
  return { hash, settled: !!hash || !!(await readGiftTime(userId)) };
};

const COPY_MS = 30_000;
const WAIT_MS = 8_000;
const STEP_MS = 500;

/**
 * The library opens while the books are being copied for the page before: waits for
 * them, so the shelf does not show empty. Returns the first book's hash, null when
 * nothing came.
 */
export const waitForGiftOnItsWay = async (userId: string): Promise<string | null> => {
  const bucket = process.env['R2_BUCKET_NAME'];
  const since = bucket ? await readGiftTime(userId) : null;
  if (!bucket || !since || Date.now() - Date.parse(since) > COPY_MS) return null;
  const end = Date.now() + WAIT_MS;
  let count = await countBooks(userId);
  while ((count ?? 0) < GIFT_PREFIXES.length && Date.now() < end) {
    await new Promise((r) => setTimeout(r, STEP_MS));
    count = await countBooks(userId);
  }
  if (!count) return null;
  return readManifest(bucket, GIFT_PREFIXES[0]!).then(
    (gift) => gift.hash,
    () => null,
  );
};
