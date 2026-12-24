import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TTSController } from '@/services/tts/TTSController';
import type { TTSClient } from '@/services/tts/TTSClient';
import type { TTSGranularity } from '@/services/tts/types';
import type { FoliateView } from '@/types/view';
import type { AppService } from '@/types/system';

// Where the voice starts, asked for from the page on screen: the real
// controller and foliate's real TTS, on a book of a few sections. A book opens
// on its cover, an image: there the voice answered « unavailable for this
// document » (24 Dec 2026, all 28 books of our library).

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
vi.mock('foliate-js/overlayer.js', () => ({ Overlayer: { highlight: 'highlightFn' } }));

function mockClient(name: string): Partial<TTSClient> {
  return {
    name,
    initialized: false,
    init: vi.fn().mockResolvedValue(true),
    stop: vi.fn().mockResolvedValue(undefined),
    getGranularities: vi.fn().mockReturnValue(['sentence'] as TTSGranularity[]),
  };
}

const page = (body: string) =>
  new DOMParser().parseFromString(
    `<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="fr" lang="fr"><head><title>Essai</title></head><body>${body}</body></html>`,
    'application/xhtml+xml',
  );
const COVER = '<div class="couverture"><img src="couverture.jpg" alt=""/></div>';
const TITLE = '<h1>Le carnet du jardinier</h1><p>Traduction française, 2026.</p>';
const CHAPTER =
  '<p id="un">Il sème au printemps.</p><p id="deux">Il attend la pluie. Il récolte en été.</p><div id="fin"><img src="jardin.jpg" alt=""/></div>';

const plain = (ssml?: string) =>
  ssml
    ?.replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const open = async (bodies: string[], at: number) => {
  const docs = bodies.map(page);
  let shown = at;
  const createDocument = vi.fn();
  const view = {
    renderer: {
      get primaryIndex() {
        return shown;
      },
      getContents: () => [{ doc: docs[shown], index: shown }],
    },
    book: {
      sections: docs.map((doc, i) => ({
        createDocument: async () => {
          createDocument(i);
          return doc;
        },
      })),
    },
    language: { isCJK: false },
    tts: null,
  } as unknown as FoliateView;
  const turnTo = vi.fn(async (index: number) => {
    shown = index;
  });
  const controller = new TTSController({} as AppService, view, false, undefined, turnTo);
  await controller.initViewTTS(at);
  const range = (id?: string) => {
    const doc = docs[at]!;
    const r = doc.createRange();
    r.selectNodeContents(id ? doc.getElementById(id)! : doc.body);
    return r;
  };
  return { controller, turnTo, createDocument, range };
};

describe('the first words the voice reads', () => {
  beforeEach(() => vi.spyOn(console, 'log').mockImplementation(() => {}));

  it('are those of the page on screen', async () => {
    const { controller, turnTo, range } = await open([COVER, TITLE, CHAPTER], 2);
    expect(plain(await controller.wordsFrom(range('deux')))).toBe(
      'Il attend la pluie. Il récolte en été.',
    );
    expect(turnTo).not.toHaveBeenCalled();
  });

  it('are those of the title page, asked for on the cover', async () => {
    const { controller, turnTo, range } = await open([COVER, TITLE, CHAPTER], 0);
    expect(plain(await controller.wordsFrom(range()))).toBe('Le carnet du jardinier');
    expect(turnTo.mock.calls).toEqual([[1]]);
  });

  it('are those of the next chapter, asked for on the picture that ends this one', async () => {
    const { controller, turnTo, range } = await open([CHAPTER, COVER, TITLE], 0);
    expect(plain(await controller.wordsFrom(range('fin')))).toBe('Le carnet du jardinier');
    expect(turnTo.mock.calls).toEqual([[2]]);
  });

  it('come from the next page with text when a PDF gives no range', async () => {
    const { controller, turnTo } = await open([COVER, COVER, TITLE], 0);
    expect(plain(await controller.wordsFrom(null))).toBe('Le carnet du jardinier');
    expect(turnTo.mock.calls).toEqual([[2]]);
  });

  it('do not exist in a comic, whose page stays where it is', async () => {
    const { controller, turnTo, createDocument, range } = await open(Array(30).fill(COVER), 3);
    expect(await controller.wordsFrom(range())).toBeUndefined();
    expect(turnTo).not.toHaveBeenCalled();
    expect(createDocument).toHaveBeenCalledTimes(10);
  });

  it('are not looked for further when the page itself is at fault', async () => {
    const { controller, turnTo } = await open([CHAPTER, TITLE], 0);
    // A range of another document: an error, not a page without words.
    const elsewhere = page(TITLE).createRange();
    await expect(controller.wordsFrom(elsewhere)).rejects.toThrow();
    expect(turnTo).not.toHaveBeenCalled();
  });
});
