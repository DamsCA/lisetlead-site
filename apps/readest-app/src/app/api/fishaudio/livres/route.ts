import { getVoiceBucket, loadOurBooks } from '@/libs/ouiread/livresVoix';
import { SHARED_BOOK_VOICE_IDS } from '@/services/tts/fishVoices';

// GET -> the fingerprints of our books, those whose audio is made once for every
// reader in Claire and Mathieu (owner's decision, 1 Dec 2026; see
// libs/ouiread/livresVoix.ts). The site reads the French ones in Claire when no
// voice was chosen for the book (useTTSControl). Public: these books are given
// to every account, and a fingerprint says nothing about who has them.
// `traduits`: the books we give in English whose French is ours too (« It Works »
// in « Ça marche »'s words, api/fishaudio/traduction), the same for every reader.
export const dynamic = 'force-dynamic';

export async function GET(): Promise<Response> {
  const bucket = getVoiceBucket();
  const { hashes, translated } = bucket
    ? await loadOurBooks(bucket)
    : { hashes: [] as string[], translated: [] as string[] };
  return Response.json(
    { hashes, traduits: translated, voices: SHARED_BOOK_VOICE_IDS },
    { headers: { 'Cache-Control': 'public, max-age=600' } },
  );
}
