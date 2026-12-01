import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TTSController } from '@/services/tts/TTSController';
import { FishAudioTTSClient } from '@/services/tts/FishAudioTTSClient';
import { TTSClient, TTSMessageEvent } from '@/services/tts/TTSClient';
import { TTSGranularity } from '@/services/tts/types';
import { sectionChunks } from '@/services/tts/bookChunks';
import { FoliateView } from '@/types/view';
import { AppService } from '@/types/system';
import { parseSSMLMarks } from '@/utils/ssml';

// Our books' audio is made once, ahead of the readers
// (scripts/voix-livres/pregenerer.mjs, owner's decision of 1 Dec 2026), from
// the sentences sectionChunks finds. The shared memory serves a reader only if
// his voice asks for the very same text, character for character: here the
// real controller reads a page with the markup of our books, the real Fish
// Audio client sends it to the server, and both must agree with sectionChunks.

vi.mock('@/services/tts/WebSpeechClient', () => ({
  WebSpeechClient: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
    Object.assign(this, mockClient('web'));
  }),
}));
vi.mock('@/services/tts/EdgeTTSClient', () => ({
  EdgeTTSClient: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
    Object.assign(this, mockClient('edge'));
  }),
}));
vi.mock('@/services/tts/TTSUtils', () => ({
  TTSUtils: {
    getPreferredClient: vi.fn().mockReturnValue(null),
    setPreferredClient: vi.fn(),
    setPreferredVoice: vi.fn(),
    getPreferredVoice: vi.fn().mockReturnValue(null),
    getLangVolume: vi.fn().mockReturnValue(1),
    sortVoicesPreferLocaleFunc: vi.fn(() => () => 0),
  },
}));
vi.mock('foliate-js/overlayer.js', () => ({ Overlayer: { highlight: 'highlightFn' } }));
vi.mock('@/services/environment', async (importActual) => ({
  ...(await importActual<typeof import('@/services/environment')>()),
  getAPIBaseUrl: () => '/api',
  isTauriAppPlatform: () => false,
  isWebAppPlatform: () => true,
}));
vi.mock('@/utils/access', async (importActual) => ({
  ...(await importActual<typeof import('@/utils/access')>()),
  getAccessToken: async () => 'reader-token',
}));

function mockClient(name: string): TTSClient {
  return {
    name,
    initialized: false,
    init: vi.fn().mockResolvedValue(true),
    shutdown: vi.fn().mockResolvedValue(undefined),
    speak: vi.fn(),
    pause: vi.fn().mockResolvedValue(true),
    resume: vi.fn().mockResolvedValue(true),
    stop: vi.fn().mockResolvedValue(undefined),
    setPrimaryLang: vi.fn(),
    setRate: vi.fn().mockResolvedValue(undefined),
    setPitch: vi.fn().mockResolvedValue(undefined),
    setVoice: vi.fn().mockResolvedValue(undefined),
    getAllVoices: vi.fn().mockResolvedValue([]),
    getVoices: vi.fn().mockResolvedValue([]),
    getGranularities: vi.fn().mockReturnValue(['sentence'] as TTSGranularity[]),
    supportsWordBoundaries: vi.fn().mockReturnValue(false),
    getVoiceId: vi.fn().mockReturnValue('voice-1'),
    getSpeakingLang: vi.fn().mockReturnValue('fr'),
  };
}

const NBSP = ' ';
const NNBSP = ' ';
// The markup of our books (ouiread-ca-marche/fabriquer.mjs, guide_fr), with
// sentences written for this test: small capitals, italics opening a sentence,
// French spaces, an ornament, numbered rules, an abbreviation, an ellipsis, a
// dash, a note call, a heading split by a line break, bold numbers in a list.
const SECTION = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="fr" lang="fr">
<head><meta charset="utf-8"/><title>Essai</title></head>
<body>
<section epub:type="chapter" aria-labelledby="essai">
<h1 id="essai">Le plan du jardinier</h1>
<div class="garder">
<p class="suite">Le jardinier avait montré son carnet à un voisin. Le voisin le lui a rendu avec ce seul mot${NBSP}: «${NBSP}Essayez.${NBSP}» Ce conseil est devenu sa règle.</p>
<p class="signature">Le voisin, 1931</p>
</div>
<p class="ornement" aria-hidden="true">◆</p>
<p class="devise">Si vous <span class="pc">semez</span> ce que vous <span class="pc">aimez</span>, vous <span class="pc">récolterez</span>.</p>
<p><em>Le carnet</em> a paru en 1931. Il tient en peu de pages${NNBSP}; on le relit pourtant toute sa vie${NNBSP}!</p>
<h2 id="regles">Trois règles</h2>
<ol>
<li>Lisez la liste trois fois par jour.</li>
<li>Pensez à ce que vous voulez — souvent, sans forcer.</li>
<li>Ne parlez de votre plan qu’à la Puissance en vous.</li>
</ol>
<p>Le Dr. Morin l’a dit avant moi... Il suffit de commencer<a epub:type="noteref" href="#n1">1</a>. Relisez les <a href="#regles">trois règles</a> chaque matin.</p>
<h1>45 graines.<br/><span class="or">En voici 6.</span></h1>
<ul class="sommaire"><li><b>02</b> Choisis bien ta terre</li><li><b>04</b> L’eau avant le soleil</li></ul>
<aside epub:type="footnote" id="n1"><p>Une note que la voix ne lit pas.</p></aside>
<p class="signature">L’auteur</p>
</section>
</body>
</html>`;

const parse = () => new DOMParser().parseFromString(SECTION, 'application/xhtml+xml');

const makeView = (doc: Document) =>
  ({
    renderer: {
      primaryIndex: 0,
      getContents: vi.fn(() => [{ doc, index: 0, overlayer: { remove: vi.fn(), add: vi.fn() } }]),
    },
    book: { sections: [{ createDocument: vi.fn().mockResolvedValue(doc) }] },
    language: { isCJK: false },
    tts: null,
    getCFI: vi.fn().mockReturnValue('cfi'),
    resolveCFI: vi.fn().mockReturnValue({ anchor: vi.fn().mockReturnValue(new Range()) }),
  }) as unknown as FoliateView;

// The whole section through the real controller: what it hands the voice.
const readWithController = async () => {
  const view = makeView(parse());
  const controller = new TTSController({} as AppService, view, false);
  const heard: string[] = [];
  controller.ttsClient.speak = vi.fn(async function* (ssml: string, _s: AbortSignal, preload) {
    if (!preload) heard.push(ssml);
    yield { code: 'end' } as TTSMessageEvent;
  }) as unknown as TTSClient['speak'];
  const ended = new Promise((resolve) => controller.addEventListener('tts-ended', resolve));
  await controller.initViewTTS(0);
  controller.setLang('fr');
  await controller.speak(view.tts!.start()!);
  await ended;
  return heard;
};

const MP3 = (() => {
  const bytes = new Uint8Array(2048);
  bytes.set([0x49, 0x44, 0x33]); // "ID3"
  return bytes;
})();
const timedResponse = () =>
  new Response(
    `data: ${JSON.stringify({
      audio_base64: Buffer.from(MP3).toString('base64'),
      chunk_seq: 0,
      chunk_audio_offset_sec: 0,
      alignment: { audio_duration: 1, segments: [{ text: 'mot', start: 0, end: 0.5 }] },
    })}\n\n`,
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );

// An <audio> that plays every clip to its end at once.
class FakeAudio extends EventTarget {
  src = '';
  paused = true;
  ended = false;
  currentTime = 0;
  playbackRate = 1;
  volume = 1;
  preload = '';
  onended: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  setAttribute() {}
  removeAttribute(name: string) {
    if (name === 'src') this.src = '';
  }
  load() {}
  play() {
    this.paused = false;
    this.ended = false;
    setTimeout(() => {
      this.paused = true;
      this.ended = true;
      this.onended?.();
    }, 0);
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

describe('the sentences of our books, as the reader’s voice asks for them', () => {
  beforeEach(() => {
    vi.stubGlobal('Audio', FakeAudio);
    vi.stubGlobal('requestAnimationFrame', () => 0);
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    let n = 0;
    URL.createObjectURL = vi.fn(() => `blob:clip-${++n}`);
    URL.revokeObjectURL = vi.fn();
  });

  it('finds every sentence the controller hands the voice, in order', async () => {
    const heard = await readWithController();
    const fromController = heard.flatMap((ssml) =>
      parseSSMLMarks(ssml, 'fr').marks.map((m) => ({ text: m.text, language: m.language })),
    );
    const chunks = sectionChunks(parse(), { primaryLang: 'fr' });
    expect(chunks).toEqual(fromController);
    // Character for character, as the page holds it: the French spaces kept,
    // the closing quote opening the next sentence (the sentence segmenter's
    // rule, not ours), the trailing space kept, the ornament, the note call
    // and the footnote left out.
    const texts = chunks.map((c) => c.text);
    expect(texts).toContain(
      `Le voisin le lui a rendu avec ce seul mot${NBSP}: «${NBSP}Essayez.${NBSP}`,
    );
    expect(texts).toContain('» Ce conseil est devenu sa règle. ');
    expect(texts).toContain(
      `Il tient en peu de pages${NNBSP}; on le relit pourtant toute sa vie${NNBSP}! `,
    );
    expect(texts).toContain('Le Dr. Morin l’a dit avant moi    ');
    expect(texts.some((t) => t.includes('◆') || t.includes('note'))).toBe(false);
    expect(chunks.every((c) => c.language === 'fr')).toBe(true);
    expect(chunks).toHaveLength(19);
  });

  it('is exactly what the Fish Audio client sends to the server', async () => {
    const heard = await readWithController();
    const sent: Array<{ url: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init: RequestInit) => {
        sent.push({ url, body: JSON.parse(String(init.body)) });
        return timedResponse();
      }),
    );
    const client = new FishAudioTTSClient({
      dispatchSpeakMark: vi.fn(),
      prepareSpeakWords: vi.fn(() => false),
      dispatchSpeakWord: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as TTSController);
    await client.init();
    client.setPrimaryLang('fr');
    for (const ssml of heard) {
      for await (const _ of client.speak(ssml, new AbortController().signal));
    }

    const texts = sectionChunks(parse(), { primaryLang: 'fr' }).map((c) => c.text);
    expect(sent.map((s) => s.body['text'])).toEqual([...new Set(texts)]);
    for (const { url, body } of sent) {
      expect(url).toBe('/api/fishaudio/tts?timestamps=1');
      expect(Object.keys(body)).toEqual(['text', 'reference_id', 'format', 'mp3_bitrate']);
      expect(body['reference_id']).toBe('da05ae30d8c0428eb47498df524e448c'); // Claire
      expect(body['format']).toBe('mp3');
      expect(body['mp3_bitrate']).toBe(128);
    }
  });
});
