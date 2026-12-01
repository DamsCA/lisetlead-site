import { TTS } from 'foliate-js/tts.js';
import { filterSSMLWithLang, parseSSMLMarks } from '@/utils/ssml';
import { ttsTextWalker } from '@/utils/ttsTextWalker';
import { cleanSSMLForSpeech, createTTSNodeFilter } from './ttsText';

export interface BookChunk {
  /** Exactly what FishAudioTTSClient sends as `text`: the shared memory's key. */
  text: string;
  /** The language the client picks the voice for (FishAudioTTSClient.getVoiceIdFromLang). */
  language: string;
}

/**
 * Every sentence a reader's premium voice asks for in one section of a book,
 * in reading order: foliate's TTS on the section's document, TTSController's
 * clean-up (and its language filter when the voice reads a translation), then
 * FishAudioTTSClient's split into marks, one request per mark.
 *
 * Used to make our books' audio once, ahead of the readers
 * (scripts/voix-livres/pregenerer.mjs): if a single character differed, the
 * shared memory would never serve it. src/__tests__/services/book-chunks.test.ts
 * holds it against the real controller and client.
 */
export const sectionChunks = (
  doc: Document,
  { primaryLang, targetLang = '' }: { primaryLang: string; targetLang?: string },
): BookChunk[] => {
  const tts = new TTS(doc, ttsTextWalker, createTTSNodeFilter(), () => {}, 'sentence');
  const chunks: BookChunk[] = [];
  for (let raw = tts.start(); raw; raw = tts.next()) {
    let ssml = cleanSSMLForSpeech(raw);
    if (targetLang) ssml = filterSSMLWithLang(ssml, targetLang);
    for (const { text, language } of parseSSMLMarks(ssml, primaryLang).marks) {
      chunks.push({ text, language });
    }
  }
  return chunks;
};
