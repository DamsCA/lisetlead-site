import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// --- Dependency mocks (must be set up before importing the hook) ---

const mockAppService = vi.hoisted(() => ({ isIOSApp: false, isMobile: false }));

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ appService: mockAppService, envConfig: {} }),
}));

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));

vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => ({ isDarkMode: false }),
}));

const mockView = {
  book: { primaryLanguage: 'en', sections: [{ id: 0 }] },
  renderer: {
    getContents: () => [{ index: 0, doc: document as unknown as Document }],
    scrollToAnchor: vi.fn(),
    primaryIndex: 0,
    scrolled: false,
    nextSection: vi.fn(),
    start: 0,
    end: 0,
    sideProp: 'height',
    goTo: vi.fn(),
  },
  resolveCFI: vi.fn().mockReturnValue({ index: 0, anchor: () => new Range() }),
  getCFI: vi.fn().mockReturnValue('cfi'),
  deselect: vi.fn(),
  resolveNavigation: vi.fn(),
  goTo: vi.fn(),
  history: { back: vi.fn(), forward: vi.fn() },
  tts: {
    getLastRange: vi.fn().mockReturnValue(null),
    highlight: vi.fn(),
  },
};

const mockProgress = {
  location: { start: { cfi: '' }, end: { cfi: '' } },
  index: 0,
  range: null,
  sectionLabel: '',
};

const mockViewSettings = {
  ttsLocation: null as string | null,
  ttsRate: 1,
  ttsHighlightOptions: { style: 'highlight', color: '#ffff00' },
  isEink: false,
  showTTSBar: false,
  ttsMediaMetadata: 'sentence',
  translationEnabled: false,
  ttsReadAloudText: 'source',
};

const mockBookData = {
  isFixedLayout: false,
  book: { primaryLanguage: 'en', title: 'T', author: 'A', coverImageUrl: '' },
};

vi.mock('@/store/readerStore', () => {
  const store = {
    hoveredBookKey: null,
    getView: () => mockView,
    getProgress: () => mockProgress,
    getViewSettings: () => mockViewSettings,
    setViewSettings: vi.fn(),
    setTTSEnabled: vi.fn(),
  };
  // Production code uses per-field selectors; mock must apply them.
  const useReaderStore = <R,>(selector?: (s: typeof store) => R) =>
    selector ? selector(store) : store;
  useReaderStore.getState = () => store;
  return { useReaderStore };
});

vi.mock('@/store/bookDataStore', () => {
  const state = { getBookData: () => mockBookData };
  return {
    useBookDataStore: <R,>(selector?: (s: typeof state) => R) =>
      selector ? selector(state) : state,
  };
});

// useTTSControl now reads progress reactively from readerProgressStore.
vi.mock('@/store/readerProgressStore', () => ({
  useBookProgress: () => mockProgress,
  getBookProgress: () => mockProgress,
}));

vi.mock('@/store/proofreadStore', () => ({
  useProofreadStore: () => ({
    getMergedRules: () => [],
  }),
}));

vi.mock('@/services/transformers/proofread', () => ({
  proofreadTransformer: {
    transform: vi.fn(async (ctx: { content: string }) => ctx.content),
  },
}));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string) => s,
}));

const mockWordsFrom = vi.hoisted(() =>
  vi.fn(async () => '<speak>hello</speak>' as string | undefined),
);

// Track TTSController instantiations — this is the assertion target.
const ttsControllerInstances: unknown[] = [];
// Gate init() calls so that handleTTSSpeak stays suspended inside an `await`.
// This is the exact point where a second concurrent invocation would otherwise
// race ahead and construct a second TTSController. The test releases all
// pending resolvers once both dispatches have had a chance to interleave.
const pendingInitResolvers: Array<() => void> = [];

vi.mock('@/services/tts', () => ({
  TTSController: vi.fn().mockImplementation(function (this: Record<string, unknown>) {
    Object.assign(this, {
      init: vi.fn().mockImplementation(
        () =>
          new Promise<void>((resolve) => {
            pendingInitResolvers.push(() => resolve());
          }),
      ),
      initViewTTS: vi.fn().mockResolvedValue(undefined),
      wordsFrom: mockWordsFrom,
      updateHighlightOptions: vi.fn(),
      setHighlightGranularity: vi.fn(),
      setLang: vi.fn(),
      setRate: vi.fn(),
      setVoice: vi.fn(),
      setTargetLang: vi.fn(),
      speak: vi.fn(),
      pause: vi.fn().mockResolvedValue(undefined),
      resume: vi.fn().mockResolvedValue(undefined),
      stop: vi.fn().mockResolvedValue(undefined),
      shutdown: vi.fn().mockResolvedValue(undefined),
      forward: vi.fn().mockResolvedValue(undefined),
      backward: vi.fn().mockResolvedValue(undefined),
      getVoices: vi.fn().mockResolvedValue([]),
      getVoiceId: vi.fn().mockReturnValue(''),
      redispatchPosition: vi.fn(),
      state: 'idle',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    });
    ttsControllerInstances.push(this);
  }),
}));

vi.mock('@/libs/mediaSession', () => ({
  TauriMediaSession: class {},
}));

vi.mock('@/utils/ssml', () => ({
  genSSMLRaw: vi.fn((s: string) => `<speak>${s}</speak>`),
  parseSSMLLang: vi.fn(() => 'en'),
}));

vi.mock('@/utils/throttle', () => ({
  throttle: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

vi.mock('@/utils/cfi', () => ({
  isCfiInLocation: () => false,
}));

// Partial: modules on the hook's import path translate their labels with
// stubTranslation at load time; without it the whole file failed to load.
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  getLocale: () => 'en',
}));

vi.mock('@/utils/ttsMetadata', () => ({
  buildTTSMediaMetadata: () => ({
    shouldUpdate: false,
    title: '',
    artist: '',
    album: '',
  }),
}));

vi.mock('@/utils/bridge', () => ({
  invokeUseBackgroundAudio: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/utils/ttsTime', () => ({
  estimateTTSTime: () => ({
    chapterRemainingSec: 0,
    bookRemainingSec: 0,
    finishAtTimestamp: 0,
  }),
}));

const { mockDeinitMediaSession, mockFollowVoice } = vi.hoisted(() => ({
  mockDeinitMediaSession: vi.fn(() => Promise.resolve()),
  mockFollowVoice: vi.fn(),
}));

vi.mock('@/app/reader/hooks/useTTSMediaSession', () => ({
  useTTSMediaSession: () => ({
    mediaSessionRef: { current: null },
    unblockAudio: vi.fn(),
    followVoice: mockFollowVoice,
    releaseUnblockAudio: vi.fn(),
    initMediaSession: vi.fn().mockResolvedValue(undefined),
    deinitMediaSession: mockDeinitMediaSession,
  }),
}));

// Imports must come AFTER vi.mock calls so they pick up the mocked modules.
import { useTTSControl } from '@/app/reader/hooks/useTTSControl';
import { invokeUseBackgroundAudio } from '@/utils/bridge';
import { eventDispatcher } from '@/utils/event';
import { parseSSMLLang } from '@/utils/ssml';
import { useReaderStore } from '@/store/readerStore';

const getSetTTSEnabledMock = () =>
  (
    useReaderStore as unknown as {
      getState: () => { setTTSEnabled: ReturnType<typeof vi.fn> };
    }
  ).getState().setTTSEnabled;

const Harness = () => {
  useTTSControl({ bookKey: 'book-1' });
  return null;
};

describe('useTTSControl concurrent tts-speak events', () => {
  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it('creates only one TTSController when two tts-speak events fire back-to-back', async () => {
    render(<Harness />);

    await act(async () => {
      // Kick off both dispatches without awaiting — this models rapid clicks
      // where the second click arrives while the first is still inside its
      // initial awaits (initMediaSession / backgroundAudio / init()).
      const p1 = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      const p2 = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });

      // Let both invocations drain microtasks and reach their gated await.
      // Without the single-flight guard in handleTTSSpeak, both invocations
      // would construct a TTSController here and both would be queued in
      // pendingInitResolvers.
      for (let i = 0; i < 10; i++) await Promise.resolve();

      // The assertion that matters: exactly one controller was constructed.
      expect(ttsControllerInstances.length).toBe(1);

      // Release any pending init() promises so the dispatch chain can unwind
      // cleanly (otherwise the act() would never settle).
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await Promise.all([p1, p2]);
    });
  });
});

describe('useTTSControl on the iPhone', () => {
  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
    vi.mocked(invokeUseBackgroundAudio).mockClear();
    mockFollowVoice.mockClear();
  });

  afterEach(() => {
    cleanup();
    mockAppService.isIOSApp = false;
  });

  const readPauseReadStop = async () => {
    render(<Harness />);
    await act(async () => {
      const p = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      for (let i = 0; i < 10; i++) await Promise.resolve();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await p;
    });
    const controller = ttsControllerInstances[0] as unknown as { state: string };
    for (const state of ['playing', 'paused']) {
      controller.state = state;
      await act(() => eventDispatcher.dispatch('tts-toggle-play', { bookKey: 'book-1' }));
    }
    await act(() => eventDispatcher.dispatch('tts-stop', { bookKey: 'book-1' }));
    return vi.mocked(invokeUseBackgroundAudio).mock.calls.map(([request]) => request);
  };

  it('keeps the app awake for a voice that reads, and says when it is paused', async () => {
    mockAppService.isIOSApp = true;
    expect(await readPauseReadStop()).toEqual([
      { enabled: true },
      { enabled: true, reading: true },
      { enabled: true, reading: false },
      { enabled: true, reading: true },
      { enabled: false },
    ]);
    expect(mockFollowVoice.mock.calls).toEqual([[true], [false], [true]]);
  });

  it('says nothing of the kind on Android', async () => {
    expect(await readPauseReadStop()).toEqual([]);
    expect(mockFollowVoice).not.toHaveBeenCalled();
  });
});

describe('useTTSControl reading the original pages of a PDF', () => {
  const { book, isFixedLayout } = mockBookData;
  const { sections } = mockView.book;

  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
    vi.mocked(parseSSMLLang).mockClear();
  });

  afterEach(() => {
    cleanup();
    Object.assign(mockBookData, { book, isFixedLayout });
    mockView.book.sections = sections;
  });

  const languageGiven = async (pageText: string) => {
    const createDocument = async () => {
      const doc = document.implementation.createHTMLDocument('');
      doc.body.innerHTML = `<div class="textLayer"><span>${pageText}</span></div>`;
      return doc;
    };
    const page = { id: 0, createDocument };
    Object.assign(mockBookData, { book: { ...book, format: 'PDF' }, isFixedLayout: true });
    mockView.book.sections = [page];
    render(<Harness />);
    await act(async () => {
      const p = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      for (let i = 0; i < 10; i++) await Promise.resolve();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await p;
    });
    return vi.mocked(parseSSMLLang).mock.calls[0]?.[1];
  };

  it('goes by the language of their text, not the one the book was given', async () => {
    const french =
      'Ceci est la première page du document et elle est pour vous. Le texte dit que la voix ' +
      'ne doit pas se tromper dans une langue qui est la nôtre, sur les pages et dans les titres.';
    expect(await languageGiven(french)).toBe('fr');
  });

  it('keeps the language of the book when the text does not tell', async () => {
    expect(await languageGiven('2026')).toBe('en');
  });
});

describe('useTTSControl on a book without words (a comic, a scanned PDF)', () => {
  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  it('says so, and leaves no icon moving over silence', async () => {
    mockWordsFrom.mockResolvedValueOnce(undefined);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const said = vi.fn();
    eventDispatcher.on('toast', said);
    render(<Harness />);
    getSetTTSEnabledMock().mockClear();
    await act(async () => {
      const p = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      for (let i = 0; i < 10; i++) await Promise.resolve();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await p;
    });
    eventDispatcher.off('toast', said);
    consoleError.mockRestore();

    const controller = ttsControllerInstances[0] as Record<'speak' | 'shutdown', unknown>;
    expect(controller.speak).not.toHaveBeenCalled();
    expect(controller.shutdown).toHaveBeenCalled();
    expect(said.mock.calls[0]![0].detail).toMatchObject({
      message: 'TTS not supported for this document',
    });
    expect(getSetTTSEnabledMock().mock.calls).toEqual([['book-1', false]]);
  });
});

describe('useTTSControl when a premium voice is refused', () => {
  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  type Listeners = { mock: { calls: [string, (e: Event) => void][] } };

  /** The voice engine says no (401: not signed in), `standard` being the device's own voice. */
  const refused = async (standard: string) => {
    const said = vi.fn();
    const stopped = vi.fn();
    eventDispatcher.on('toast', said);
    eventDispatcher.on('tts-stop', stopped);
    render(<Harness />);
    await act(async () => {
      const p = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      for (let i = 0; i < 10; i++) await Promise.resolve();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await p;
    });
    const controller = ttsControllerInstances[0] as Record<string, unknown>;
    Object.assign(controller, {
      ttsFishClient: { name: 'fish-audio' },
      getSpeakingLang: () => 'en',
      getStandardVoiceId: vi.fn().mockResolvedValue(standard),
      start: vi.fn().mockResolvedValue(undefined),
    });
    const listener = (controller['addEventListener'] as unknown as Listeners).mock.calls.find(
      ([name]) => name === 'tts-engine-down',
    )![1];
    await act(async () => {
      listener(
        new CustomEvent('tts-engine-down', { detail: { engine: 'Fish Audio', status: 401 } }),
      );
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    eventDispatcher.off('toast', said);
    eventDispatcher.off('tts-stop', stopped);
    return { controller, said: said.mock.calls.map(([e]) => e.detail.message), stopped };
  };

  it('goes on with the voice of the device, and says so', async () => {
    const { controller, said, stopped } = await refused('system-voice');
    expect(controller['start']).toHaveBeenCalled();
    expect(stopped).not.toHaveBeenCalled();
    expect(said).toEqual([
      'Sign in to listen with a premium voice: reading goes on with the standard voice.',
    ]);
  });

  it('never announces a reading that no voice can do', async () => {
    const { controller, said, stopped } = await refused('');
    expect(controller['start']).not.toHaveBeenCalled();
    expect(stopped).toHaveBeenCalled();
    expect(said).toEqual(['Sign in to listen: this device has no voice of its own here.']);
  });
});

describe('useTTSControl tts-sync-request (mode-entry replay)', () => {
  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  const startSession = async () => {
    render(<Harness />);
    await act(async () => {
      const p = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      for (let i = 0; i < 10; i++) await Promise.resolve();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await p;
    });
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    return ttsControllerInstances[0] as { redispatchPosition: ReturnType<typeof vi.fn> };
  };

  it('replays the current position then the playback state when a session exists', async () => {
    const controller = await startSession();
    const order: string[] = [];
    controller.redispatchPosition.mockImplementation(() => order.push('position'));
    const stateListener = (e: Event) => {
      order.push(`state:${(e as CustomEvent).detail.state}`);
    };
    eventDispatcher.on('tts-playback-state', stateListener);

    await act(async () => {
      await eventDispatcher.dispatch('tts-sync-request', { bookKey: 'book-1' });
    });

    eventDispatcher.off('tts-playback-state', stateListener);
    // Position-before-state is required so RSVP's 'paused' handler (which drops
    // following) can't discard the replayed position.
    expect(order).toEqual(['position', 'state:playing']);
  });

  it('ignores a sync request for a different book', async () => {
    const controller = await startSession();
    controller.redispatchPosition.mockClear();

    await act(async () => {
      await eventDispatcher.dispatch('tts-sync-request', { bookKey: 'other-book' });
    });

    expect(controller.redispatchPosition).not.toHaveBeenCalled();
  });

  it('is a no-op once the session has stopped', async () => {
    const controller = await startSession();
    await act(async () => {
      await eventDispatcher.dispatch('tts-stop', { bookKey: 'book-1' });
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    controller.redispatchPosition.mockClear();

    await act(async () => {
      await eventDispatcher.dispatch('tts-sync-request', { bookKey: 'book-1' });
    });

    expect(controller.redispatchPosition).not.toHaveBeenCalled();
  });
});

describe('useTTSControl handleStop resilience (#4676)', () => {
  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
    mockDeinitMediaSession.mockReset();
    mockDeinitMediaSession.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  const startSession = async () => {
    render(<Harness />);
    await act(async () => {
      const p = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      for (let i = 0; i < 10; i++) await Promise.resolve();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await p;
    });
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });
    return ttsControllerInstances[0] as { shutdown: ReturnType<typeof vi.fn> };
  };

  it('disables TTS even when controller.shutdown rejects', async () => {
    // Regression: a native teardown that throws (observed with iOS system TTS)
    // must not skip the state resets that turn the TTS icon off.
    const controller = await startSession();
    const setTTSEnabled = getSetTTSEnabledMock();
    setTTSEnabled.mockClear();
    controller.shutdown.mockRejectedValueOnce(new Error('native teardown failed'));

    await act(async () => {
      await eventDispatcher.dispatch('tts-stop', { bookKey: 'book-1' });
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    expect(setTTSEnabled).toHaveBeenCalledWith('book-1', false);
  });

  it('disables TTS even when controller.shutdown never resolves', async () => {
    // The state resets must run before (not after) the teardown await, so a
    // hung native teardown can never leave the TTS icon stuck on.
    const controller = await startSession();
    const setTTSEnabled = getSetTTSEnabledMock();
    setTTSEnabled.mockClear();
    controller.shutdown.mockReturnValueOnce(new Promise<void>(() => {}));

    await act(async () => {
      // Do not await the dispatch: handleStop intentionally never settles here.
      eventDispatcher.dispatch('tts-stop', { bookKey: 'book-1' });
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    expect(setTTSEnabled).toHaveBeenCalledWith('book-1', false);
  });

  it('tears down the media session even when controller.shutdown never resolves', async () => {
    // Regression for the lock-screen Now Playing lingering with iOS system TTS:
    // the media-session teardown must not be gated behind the controller's own
    // shutdown, which can stall.
    const controller = await startSession();
    mockDeinitMediaSession.mockClear();
    controller.shutdown.mockReturnValueOnce(new Promise<void>(() => {}));

    await act(async () => {
      eventDispatcher.dispatch('tts-stop', { bookKey: 'book-1' });
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    expect(mockDeinitMediaSession).toHaveBeenCalled();
  });
});

describe('useTTSControl stopped while the voice is on its way', () => {
  type FakeController = Record<
    'speak' | 'shutdown' | 'addEventListener' | 'initViewTTS',
    ReturnType<typeof vi.fn>
  >;

  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
  });

  afterEach(() => {
    cleanup();
  });

  const settle = async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  };

  it('does not start to read after all', async () => {
    render(<Harness />);
    await act(async () => {
      const start = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      await settle();
      await eventDispatcher.dispatch('tts-stop', { bookKey: 'book-1' });
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await start;
    });

    const controller = ttsControllerInstances[0] as FakeController;
    expect(controller.initViewTTS).not.toHaveBeenCalled();
    expect(controller.speak).not.toHaveBeenCalled();
    // Once at the stop, once more for what opened after it.
    expect(controller.shutdown).toHaveBeenCalledTimes(2);
  });

  it('can be started again at once', async () => {
    render(<Harness />);
    await act(async () => {
      const first = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      await settle();
      await eventDispatcher.dispatch('tts-stop', { bookKey: 'book-1' });
      const second = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      await settle();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await Promise.all([first, second]);
    });

    expect(ttsControllerInstances).toHaveLength(2);
    const [stopped, reading] = ttsControllerInstances as FakeController[];
    expect(stopped!.speak).not.toHaveBeenCalled();
    expect(reading!.speak).toHaveBeenCalledTimes(1);
    // The first one's end must not close the page the second one reads.
    expect(stopped!.shutdown).toHaveBeenCalledTimes(1);
  });
});

describe('useTTSControl handleHighlightMark cross-section navigation', () => {
  beforeEach(() => {
    ttsControllerInstances.length = 0;
    pendingInitResolvers.length = 0;
    mockView.renderer.scrollToAnchor.mockClear();
    mockView.renderer.goTo.mockClear();
    mockView.goTo.mockClear();
    mockView.resolveCFI.mockReset();
    mockViewSettings.ttsLocation = null;
  });

  afterEach(() => {
    cleanup();
  });

  const setupAndCaptureHighlightHandler = async () => {
    render(<Harness />);

    await act(async () => {
      const p = eventDispatcher.dispatch('tts-speak', { bookKey: 'book-1' });
      for (let i = 0; i < 10; i++) await Promise.resolve();
      while (pendingInitResolvers.length > 0) pendingInitResolvers.shift()!();
      await p;
    });

    // Let the listener-registration useEffect run.
    await act(async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
    });

    const controller = ttsControllerInstances[0] as {
      addEventListener: { mock: { calls: [string, (e: Event) => void][] } };
    };
    const calls = controller.addEventListener.mock.calls;
    const entry = calls.find(([name]) => name === 'tts-highlight-mark');
    if (!entry) throw new Error('tts-highlight-mark listener was not registered');
    return entry[1];
  };

  it('navigates to the cfi via view.goTo when TTS crosses into a new section', async () => {
    const handler = await setupAndCaptureHighlightHandler();

    // primaryIndex is 0 (current view section). Make the TTS cfi resolve to section 1.
    mockView.resolveCFI.mockReturnValue({ index: 1, anchor: () => new Range() });

    await act(async () => {
      handler(new CustomEvent('tts-highlight-mark', { detail: { cfi: 'epubcfi(/6/8!/4/2)' } }));
    });

    expect(mockView.goTo).toHaveBeenCalledWith('epubcfi(/6/8!/4/2)');
    expect(mockView.renderer.scrollToAnchor).not.toHaveBeenCalled();
  });

  it('keeps in-section behaviour: scrolls via renderer without navigating', async () => {
    const handler = await setupAndCaptureHighlightHandler();

    mockView.resolveCFI.mockReturnValue({ index: 0, anchor: () => new Range() });

    await act(async () => {
      handler(new CustomEvent('tts-highlight-mark', { detail: { cfi: 'epubcfi(/6/4!/4/2)' } }));
    });

    expect(mockView.renderer.scrollToAnchor).toHaveBeenCalledTimes(1);
    expect(mockView.goTo).not.toHaveBeenCalled();
  });
});
