import { NextRequest } from 'next/server';
import { getSubscriptionPlan, validateUserAndToken } from '@/utils/access';
import { createSupabaseAdminClient } from '@/utils/supabase';
import { UsageStatsManager } from '@/utils/usage';
import { FISH_AUDIO_VOICE_IDS, SHARED_BOOK_VOICE_IDS } from '@/services/tts/fishVoices';
import { getVoiceBucket, isOurBookText } from '@/libs/ouiread/livresVoix';
import { zoneAbonne } from '@/libs/ouiread/zoneAbonne';
import type { Zone } from '@/libs/payment/stripe/zones';

// Server-side proxy for Fish Audio TTS, the premium voices of Lis et Lead.
// Used by the web platform because the Fish Audio REST API does not send CORS
// headers and because the API key must stay on the server. The Tauri apps go
// through the relay (relay/fish-audio) instead. See FishAudioTTSClient.
//
// Premium voices are a Plus feature, metered per month. For the launch they run
// on Fish Audio's free model (S2.1 Pro Free, $0, "fair-use limits" — the docs
// say it is for testing, development and smaller businesses, and recommend the
// paid s2.1-pro for production; docs.fish.audio, read 23 Nov 2026). The owner's
// choice: free model while the audience grows, the paid one ($15 per million
// UTF-8 bytes) once subscriptions pay for it — then only this line changes.
// A free reader gets a short taste each month to hear the difference.
const FISH_AUDIO_TTS_URL = 'https://api.fish.audio/v1/tts';
// ?timestamps=1: same synthesis plus per-word timings, streamed back untouched
// as Server-Sent Events (parsed by services/tts/fishTimestamps.ts).
const FISH_AUDIO_TIMED_URL = 'https://api.fish.audio/v1/tts/stream/with-timestamp';
const FISH_AUDIO_MODEL = 's2.1-pro-free';
// Plus, by the price paid (owner's rule, 29 Nov 2026: a subscriber never costs
// more than he pays, even on the paid model at $15 per million bytes): about
// 2 hours a month at the full price, 1 hour at the Africa price. Measured on
// the Plus voice (public/tutoriel/voix/l4-page-lue.mp3: 373 characters in
// 22.7 s), an hour is about 59,000 characters.
const PAID_VOICE_CHARS_PER_MONTH: Record<Zone, number> = { monde: 120_000, afrique: 60_000 };
const FREE_VOICE_CHARS_PER_MONTH = 2_500; // ~2 minutes
const USAGE_TYPE = 'premium_voice_chars';
// Our books in Claire or Mathieu are free for every reader (see below), but a
// sentence the shared memory does not have yet is still bounded per reader,
// against abuse: all three books given at sign-up (about 40,000 characters) in
// both voices, with room to spare. Most of it is made once ahead of the
// readers (scripts/voix-livres/pregenerer.mjs), so a reader rarely uses any.
const OUR_BOOKS_USAGE_TYPE = 'our_books_voice_chars';
const OUR_BOOKS_VOICE_CHARS_PER_MONTH = 150_000;
// And for all readers together, per day (audit of 2 Dec 2026: accounts are
// free and unlimited, and any new cut of a passage of our books counted as
// ours, so scripts could keep Fish busy — five requests at once for the whole
// account — and break its fair use). Our books are made ahead, so readers
// need little; past this, they still hear what the shared memory has.
const OUR_BOOKS_ALL_USAGE_TYPE = 'our_books_new_chars_all_readers';
const OUR_BOOKS_ALL_CHARS_PER_DAY = 200_000;
const MAX_CHARS_PER_REQUEST = 2_000;
const MAX_BODY_CHARS = 16_000;

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const refuse = (status: number, error: string) => Response.json({ error }, { status });

// The account the all-readers count of our books is kept on (usage_stats needs
// a real account): the owner's first account in admins_stats. Read once.
let counterAccount: Promise<string | null> | null = null;
const readCounterAccount = async (): Promise<string | null> => {
  try {
    const { data } = await createSupabaseAdminClient()
      .from('admins_stats')
      .select('user_id')
      .order('user_id')
      .limit(1)
      .maybeSingle();
    return (data as { user_id?: string } | null)?.user_id ?? null;
  } catch {
    return null;
  }
};
const ourBooksCounterAccount = async (): Promise<string | null> => {
  counterAccount ??= readCounterAccount();
  const id = await counterAccount;
  if (!id) counterAccount = null;
  return id;
};

// A few accounts listen without the monthly cap (the owner's own, for the
// readers' leaderboard): public.plans.voice_unlimited, set by hand in the
// database, never from the app. Any failure reads as "no", so the cap holds.
const hasUnlimitedVoice = async (userId: string): Promise<boolean> => {
  try {
    const { data, error } = await createSupabaseAdminClient()
      .from('plans')
      .select('voice_unlimited')
      .eq('id', userId)
      .maybeSingle();
    return !error && data?.voice_unlimited === true;
  } catch {
    return false;
  }
};

// Shared memory of the premium voice: the same sentence, read by the same
// voice with the same settings, is synthesized once for everyone, then served
// from R2 (prefix voix/). For a subscriber a hit does not count against the
// monthly allowance. For a free reader it does (the owner's rule, 23 Nov 2026:
// free readers must feel what they are missing, never live off the memory),
// except for our own books in their two voices.
//
// Our books (owner's decision, 1 Dec 2026): the books Lis et Lead gives away,
// then its library, are read once in two voices only, Claire and Mathieu, and
// every reader, free readers included, hears them from the shared memory
// without it counting against anything; for any other voice the reader takes
// the phone's free voices. A sentence is ours when it is a piece of one of
// their texts (libs/ouiread/livresVoix.ts) and is read by one of those two
// voices. In any other voice our books count like any other book: this
// replaced the welcome book's rule (« Ça marche », free in every voice, 23 Nov).

const cacheKeyFor = async (body: string, timed: boolean) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `voix/${FISH_AUDIO_MODEL}/${timed ? 'timed' : 'mp3'}/${hex}`;
};

export async function POST(req: NextRequest) {
  const { user, token } = await validateUserAndToken(req.headers.get('authorization'));
  if (!user || !token) return refuse(401, 'NOT_AUTHENTICATED');

  const apiKey = process.env['FISHAUDIO_API_KEY'];
  if (!apiKey) return refuse(503, 'Premium voices not configured');

  const raw = await req.text();
  if (raw.length > MAX_BODY_CHARS) return refuse(413, 'body too large');
  let text = '';
  let voice = '';
  try {
    const parsed = JSON.parse(raw) as { text?: unknown; reference_id?: unknown };
    text = typeof parsed.text === 'string' ? parsed.text : '';
    voice = typeof parsed.reference_id === 'string' ? parsed.reference_id : '';
  } catch {
    return refuse(400, 'invalid json');
  }
  if (!text.trim()) return refuse(400, 'text required');
  if (text.length > MAX_CHARS_PER_REQUEST) return refuse(413, 'text too long');
  if (!FISH_AUDIO_VOICE_IDS.has(voice)) return refuse(400, 'unknown voice');
  // Never forward what the reader sent: only our voices, our format (no
  // voice cloning, no other voice, no other model or format on the account).
  // Same fields and order as the app sends, so the shared memory still matches.
  const body = JSON.stringify({ text, reference_id: voice, format: 'mp3', mp3_bitrate: 128 });

  const timed = req.nextUrl.searchParams.get('timestamps') === '1';
  const contentType = timed ? 'text/event-stream' : 'audio/mpeg';
  const bucket = getVoiceBucket();
  const cacheKey = await cacheKeyFor(body, timed);

  const plan = getSubscriptionPlan(token);
  const paid = plan !== 'free';
  const ours = SHARED_BOOK_VOICE_IDS.includes(voice) && (await isOurBookText(text, bucket));
  const unlimited = !ours && (await hasUnlimitedVoice(user.id));
  const meta = { plan_type: plan, source: 'fish_audio' };
  // What has been reserved (counted before the work, see UsageStatsManager.reserve)
  // and must be handed back if Fish Audio does not deliver.
  let reserved: { type: string; amount: number } | null = null;
  let releaseAll: (() => Promise<void>) | null = null;
  const handBack = async () => {
    if (releaseAll) return releaseAll();
    if (reserved) await UsageStatsManager.release(user.id, reserved.type, reserved.amount);
  };

  // A free reader's taste counts every sentence outside our books, even one
  // the shared memory could serve, and is reserved before anything else.
  if (!paid && !ours && !unlimited) {
    const r = await UsageStatsManager.reserve(
      user.id,
      USAGE_TYPE,
      text.length,
      'monthly',
      FREE_VOICE_CHARS_PER_MONTH,
      meta,
    );
    if (r.status === 'over') return refuse(402, 'PLUS_REQUIRED');
    if (r.status === 'error') return refuse(503, 'usage unavailable');
    reserved = { type: USAGE_TYPE, amount: text.length };
  }

  if (bucket) {
    const hit = await bucket.get(cacheKey).catch(() => null);
    if (hit) {
      return new Response(await hit.arrayBuffer(), {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'no-store',
          // Said for our books only (public texts; pregenerer.mjs counts with
          // it): for any other text it would tell what other readers read.
          ...(ours ? { 'X-Voice-Cache': 'hit' } : {}),
        },
      });
    }
  }

  // A new synthesis: our books and subscribers reserve it now. An unlimited
  // account is never capped, on our books either: that is how the owner's
  // account makes their audio ahead of the readers (pregenerer.mjs).
  let tracked = unlimited;
  if (!reserved && !unlimited) {
    if (ours && (await hasUnlimitedVoice(user.id))) {
      tracked = true;
    } else {
      const type = ours ? OUR_BOOKS_USAGE_TYPE : USAGE_TYPE;
      const cap = ours
        ? OUR_BOOKS_VOICE_CHARS_PER_MONTH
        : PAID_VOICE_CHARS_PER_MONTH[await zoneAbonne(user.id, req.headers.get('cf-ipcountry'))];
      const r = await UsageStatsManager.reserve(user.id, type, text.length, 'monthly', cap, meta);
      if (r.status === 'over') return refuse(429, 'VOICE_QUOTA_EXCEEDED');
      if (r.status === 'error') return refuse(503, 'usage unavailable');
      reserved = { type, amount: text.length };
      if (ours) {
        // All readers together, per day. Unreadable count: the reader's own
        // cap above still holds.
        const counter = await ourBooksCounterAccount();
        const all = counter
          ? await UsageStatsManager.reserve(
              counter,
              OUR_BOOKS_ALL_USAGE_TYPE,
              text.length,
              'daily',
              OUR_BOOKS_ALL_CHARS_PER_DAY,
              meta,
            )
          : null;
        if (all?.status === 'over') {
          await handBack();
          // 503: the app goes on with a standard voice, as when Fish is busy.
          return refuse(503, 'OUR_BOOKS_BUSY');
        }
        if (counter && all?.status === 'ok') {
          const own = reserved;
          reserved = null;
          const handBackBoth = async () => {
            await UsageStatsManager.release(user.id, own.type, own.amount);
            await UsageStatsManager.release(counter, OUR_BOOKS_ALL_USAGE_TYPE, text.length);
          };
          releaseAll = handBackBoth;
        }
      }
    }
  }

  let upstream: Response;
  try {
    upstream = await fetch(timed ? FISH_AUDIO_TIMED_URL : FISH_AUDIO_TTS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        model: FISH_AUDIO_MODEL,
      },
      body,
    });
  } catch (err) {
    await handBack();
    const message = err instanceof Error ? err.message : String(err);
    return new Response(`Fish Audio upstream error: ${message}`, { status: 502 });
  }

  if (!upstream.ok) {
    await handBack();
    const detail = await upstream.text().catch(() => '');
    // The account's own refusals (no credit left, bad key) and Fish's
    // concurrency limit (5 requests at once for the whole account) are not
    // the reader's: they must not read as "go Plus" or "your hours are used".
    // 503 makes the app go on with a standard voice.
    const status = [401, 402, 429].includes(upstream.status) ? 503 : upstream.status;
    return new Response(detail || `Fish Audio TTS failed (${upstream.status})`, { status });
  }

  // Read whole (the app reads the whole answer anyway) to keep a copy.
  const audio = await upstream.arrayBuffer();
  if (!audio.byteLength) {
    await handBack();
    return new Response('No audio data received.', { status: 502 });
  }
  if (bucket) {
    await bucket
      .put(cacheKey, audio, { httpMetadata: { contentType } })
      .catch((err) => console.error('Voice cache write failed:', err));
  }

  // Unlimited accounts are not capped, but their listening is still recorded.
  if (tracked) {
    await UsageStatsManager.trackUsage(
      user.id,
      ours ? OUR_BOOKS_USAGE_TYPE : USAGE_TYPE,
      text.length,
      meta,
    );
  }

  return new Response(audio, {
    status: 200,
    headers: {
      'Content-Type': contentType,
      'Cache-Control': 'no-store',
      ...(ours ? { 'X-Voice-Cache': 'miss' } : {}),
    },
  });
}
