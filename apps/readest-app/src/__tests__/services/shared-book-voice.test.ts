import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { TTSController } from '@/services/tts/TTSController';
import { TTSClient, TTSMessageEvent } from '@/services/tts/TTSClient';
import { TTSGranularity } from '@/services/tts/types';
import { TTSUtils } from '@/services/tts/TTSUtils';
import { FoliateView } from '@/types/view';
import { AppService } from '@/types/system';

// Our books are read once for every reader in Claire and Mathieu, free in
// those two voices (owner's decision, 1 Dec 2026). On the site, a book of ours
// for which the reader chose no voice is read in Claire, or in Mathieu when he
// is the reader's French premium voice, for that reading only: the reader's
// saved choice (often the standard voice a used-up free taste switched him to)
// stays for his other books.

const CLAIRE = 'da05ae30d8c0428eb47498df524e448c';
const MATHIEU = 'b6efa2e7896645c28589046c576ddb2e';
const CLEMENCE = 'a288bdc744da4ad194921adad6863175';
const SARAH = '933563129e564b19a115bedd57b7406a';

const saved = vi.hoisted(() => ({
  client: null as string | null,
  voices: {} as Record<string, string>,
}));

vi.mock('@/services/tts/WebSpeechClient', () => ({
  WebSpeechClient: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
    Object.assign(this, mockClient('web'));
  }),
}));
vi.mock('@/services/tts/EdgeTTSClient', () => ({
  EdgeTTSClient: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
    Object.assign(this, mockClient('edge-tts'));
  }),
}));
vi.mock('@/services/tts/TTSUtils', () => ({
  TTSUtils: {
    getPreferredClient: vi.fn(() => saved.client),
    setPreferredClient: vi.fn(),
    setPreferredVoice: vi.fn((engine: string, lang: string, id: string) => {
      saved.voices[`${engine}-${lang.slice(0, 2)}`] = id;
    }),
    getPreferredVoice: vi.fn(
      (engine: string, lang: string) => saved.voices[`${engine}-${lang.slice(0, 2)}`] ?? null,
    ),
    getLangVolume: vi.fn(() => 1),
    sortVoicesPreferLocaleFunc: vi.fn(() => () => 0),
  },
}));
vi.mock('foliate-js/overlayer.js', () => ({ Overlayer: { highlight: 'highlightFn' } }));
vi.mock('@/services/features', async (importActual) => ({
  ...(await importActual<typeof import('@/services/features')>()),
  FISH_VOICE_BY_DEFAULT: true,
  FISH_THROUGH_OUR_SITE: true,
}));
vi.mock('@/services/environment', async (importActual) => ({
  ...(await importActual<typeof import('@/services/environment')>()),
  getAPIBaseUrl: () => '/api',
  isTauriAppPlatform: () => false,
  isWebAppPlatform: () => true,
}));

function mockClient(name: string): TTSClient {
  return {
    name,
    initialized: true,
    init: vi.fn().mockResolvedValue(true),
    shutdown: vi.fn().mockResolvedValue(undefined),
    speak: vi.fn(async function* () {
      yield { code: 'end' } as TTSMessageEvent;
    }),
    pause: vi.fn().mockResolvedValue(true),
    resume: vi.fn().mockResolvedValue(true),
    stop: vi.fn().mockResolvedValue(undefined),
    setPrimaryLang: vi.fn(),
    setRate: vi.fn().mockResolvedValue(undefined),
    setPitch: vi.fn().mockResolvedValue(undefined),
    setVoice: vi.fn().mockResolvedValue(undefined),
    getAllVoices: vi.fn().mockResolvedValue([{ id: `${name}-fr`, name, lang: 'fr-FR' }]),
    getVoices: vi.fn().mockResolvedValue([]),
    getGranularities: vi.fn().mockReturnValue(['sentence'] as TTSGranularity[]),
    supportsWordBoundaries: vi.fn().mockReturnValue(false),
    getVoiceId: vi.fn().mockReturnValue(`${name}-fr`),
    getVoiceIdFromLang: vi.fn(async () => `${name}-fr`),
    getSpeakingLang: vi.fn().mockReturnValue('fr'),
  };
}

const makeController = async () => {
  const controller = new TTSController({} as AppService, {} as FoliateView, true);
  await controller.init();
  return controller;
};

describe('our books, read in the voice their shared audio is made in', () => {
  beforeEach(() => {
    // A free reader whose monthly taste ran out: the reading switched him to
    // the standard voice, saved for every book.
    saved.client = 'edge-tts';
    saved.voices = { 'edge-tts-fr': 'edge-tts-fr', 'fish-audio-fr': CLEMENCE };
    vi.mocked(TTSUtils.setPreferredClient).mockClear();
    vi.mocked(TTSUtils.setPreferredVoice).mockClear();
  });

  it('reads in Claire for this reading, the reader’s saved choice left alone', async () => {
    const controller = await makeController();
    expect(controller.ttsClient.name).toBe('edge-tts');
    expect(await controller.readWithSharedBookVoice()).toBe(true);
    expect(controller.ttsClient).toBe(controller.ttsFishClient);
    expect(await controller.getVoiceIdForLang('fr')).toBe(CLAIRE);
    expect(TTSUtils.setPreferredClient).not.toHaveBeenCalled();
    expect(TTSUtils.setPreferredVoice).not.toHaveBeenCalled();
    // The next book opens as before.
    const next = await makeController();
    expect(next.ttsClient.name).toBe('edge-tts');
  });

  it('keeps Mathieu when he is the reader’s French premium voice', async () => {
    saved.voices['fish-audio-fr'] = MATHIEU;
    const controller = await makeController();
    await controller.readWithSharedBookVoice();
    expect(await controller.getVoiceIdForLang('fr')).toBe(MATHIEU);
  });

  it('leaves English to the reader’s English voice', async () => {
    const controller = await makeController();
    await controller.readWithSharedBookVoice();
    expect(await controller.getVoiceIdForLang('en')).toBe(SARAH);
  });

  it('gives way to a voice the reader picks', async () => {
    const controller = await makeController();
    await controller.readWithSharedBookVoice();
    await controller.setVoice(CLEMENCE, 'fr');
    expect(TTSUtils.setPreferredVoice).toHaveBeenCalledWith('fish-audio', 'fr', CLEMENCE);
    expect(await controller.getVoiceIdForLang('fr')).toBe(CLEMENCE);
  });
});

describe('which books are ours', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('asks the server once, and answers by fingerprint', async () => {
    const fetchMock = vi.fn(async () => Response.json({ hashes: ['h-ca-marche', 'h-guide'] }));
    vi.stubGlobal('fetch', fetchMock);
    const { isOurBook } = await import('@/services/tts/ourBooks');
    expect(await isOurBook('h-ca-marche')).toBe(true);
    expect(await isOurBook('h-other')).toBe(false);
    expect(await isOurBook(undefined)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/fishaudio/livres');
  });

  it('answers "not ours" when the server cannot, and asks again next time', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('down', { status: 503 }))
      .mockResolvedValueOnce(Response.json({ hashes: ['h-ca-marche'] }));
    vi.stubGlobal('fetch', fetchMock);
    const { isOurBook } = await import('@/services/tts/ourBooks');
    expect(await isOurBook('h-ca-marche')).toBe(false);
    expect(await isOurBook('h-ca-marche')).toBe(true);
  });
});
