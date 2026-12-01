import { createRejectFilter } from '@/utils/node';

// What the voice is given to read, shared by TTSController and by the
// pre-generation of our books' audio (bookChunks.ts): both must produce the
// very same sentences, or the audio made ahead never matches what a reader's
// voice asks for. No DOM global is touched at module load.

/** The nodes foliate's TTS skips: ruby annotations, line breaks, footnotes. */
export const createTTSNodeFilter = () =>
  createRejectFilter({
    tags: ['rt', 'canvas', 'br'],
    // Footnotes/endnotes are hidden in the rendered page (see the
    // `.epubtype-footnote`/`aside[epub|type]` rules in getPageLayoutStyles);
    // skip them in TTS too, including for background sections whose
    // documents are loaded without those styles.
    classes: [
      'annotationLayer',
      'epubtype-footnote',
      'duokan-footnote-content',
      'duokan-footnote-item',
    ],
    attributeTokens: [
      {
        tag: 'aside',
        attribute: 'epub:type',
        tokens: ['footnote', 'endnote', 'note', 'rearnote'],
      },
    ],
    contents: [{ tag: 'a', content: /^[\[\(]?[\*\d]+[\)\]]?$/ }],
  });

/** The SSML clean-up before the voice: emphasis, dashes, ellipses, asterisks. */
export const cleanSSMLForSpeech = (ssml: string) =>
  ssml
    .replace(/<emphasis[^>]*>([^<]+)<\/emphasis>/g, '$1')
    .replace(/[–—]/g, ',')
    .replace(/<break\b[^>]*\/?>/g, ' ')
    .replace(/\.{3,}/g, '   ')
    .replace(/……/g, '  ')
    .replace(/\*/g, ' ')
    .replace(/·/g, ' ');
