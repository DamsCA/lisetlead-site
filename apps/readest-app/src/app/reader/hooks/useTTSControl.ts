import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useAuth } from '@/context/AuthContext';
import { useThemeStore } from '@/store/themeStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useBookProgress } from '@/store/readerProgressStore';
import { useProofreadStore } from '@/store/proofreadStore';
import { TransformContext } from '@/services/transformers/types';
import {
  applyRulesToText,
  getCorrectionRules,
  proofreadTransformer,
} from '@/services/transformers/proofread';
import { useTranslation } from '@/hooks/useTranslation';
import { TTSController, TTSMark, TTSHighlightOptions, TTSVoicesGroup } from '@/services/tts';
import { TTSUtils } from '@/services/tts/TTSUtils';
import {
  resolveTranslator,
  getFromCache,
  storeInCache,
  preprocess as preprocessTranslations,
  polish,
  type TranslatorName,
} from '@/services/translators';
import { TauriMediaSession } from '@/libs/mediaSession';
import { eventDispatcher } from '@/utils/event';
import { pdfPagesLanguage } from '@/services/tts/pdfPages';
import { genSSMLRaw, parseSSMLLang } from '@/utils/ssml';
import { throttle } from '@/utils/throttle';
import { isCfiInLocation } from '@/utils/cfi';
import { getLocale } from '@/utils/misc';
import { buildTTSMediaMetadata } from '@/utils/ttsMetadata';
import { invokeUseBackgroundAudio } from '@/utils/bridge';
import { estimateTTSTime } from '@/utils/ttsTime';
import { SLEEP_CHAPTER_END, SLEEP_OFF, SleepState, SleepTimer } from '@/utils/sleepTimer';
import { chapterLine, chapterTarget, isAnotherChapter } from '@/utils/ttsChapter';
import { saveViewChoices, saveViewSettings } from '@/helpers/settings';
import {
  forgetPremiumRefusal,
  isPremiumRefused,
  premiumAccount,
  rememberPremiumRefusal,
} from '@/services/tts/premiumRefusal';
import { FoliateView } from '@/types/view';
import { useTTSMediaSession } from './useTTSMediaSession';
import { mesurer } from '@/utils/mesure';
import { offrirPlus, peutOffrirPlus, prenomVoix } from '@/utils/offrePlus';
import { FISH_AUDIO_VOICES } from '@/services/tts/fishVoices';
import { hasOurTranslation, isOurBook } from '@/services/tts/ourBooks';
import { ourTranslationOf, ourTranslationsReady } from '@/services/translators/ourTranslations';
import { FISH_VOICE_BY_DEFAULT } from '@/services/features';
import { isSameLang } from '@/utils/lang';

interface UseTTSControlProps {
  bookKey: string;
  onRequestHidePanel?: () => void;
}

export const useTTSControl = ({ bookKey, onRequestHidePanel }: UseTTSControlProps) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { user } = useAuth();
  const { isDarkMode } = useThemeStore();
  const getBookData = useBookDataStore((s) => s.getBookData);
  const getView = useReaderStore((s) => s.getView);
  const getProgress = useReaderStore((s) => s.getProgress);
  const getViewSettings = useReaderStore((s) => s.getViewSettings);
  const setViewSettings = useReaderStore((s) => s.setViewSettings);
  const setTTSEnabled = useReaderStore((s) => s.setTTSEnabled);
  const { getMergedRules } = useProofreadStore();

  const [ttsLang, setTtsLang] = useState<string>('en');
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [showIndicator, setShowIndicator] = useState(false);
  const [showBackToCurrentTTSLocation, setShowBackToCurrentTTSLocation] = useState(false);

  const [sleepState, setSleepState] = useState<SleepState>({ deadline: 0, leftMs: 0 });
  const sleepTimerRef = useRef<SleepTimer | null>(null);

  const followingTTSLocationRef = useRef(true);
  const sectionChangingTimestampRef = useRef(0);
  const previousSectionLabelRef = useRef<string | undefined>(undefined);
  const ttsControllerRef = useRef<TTSController | null>(null);
  const isStartingTTSRef = useRef(false);
  // The current start: a start whose number is no longer this one was stopped.
  const startIdRef = useRef(0);
  // Last broadcast playback state, so a follower engaging mid-session can be
  // replayed the current state on demand (see handleTTSSyncRequest).
  const playbackStateRef = useRef<'playing' | 'paused' | 'stopped'>('stopped');
  const [ttsController, setTtsController] = useState<TTSController | null>(null);
  const [ttsClientsInited, setTtsClientsInitialized] = useState(false);

  const {
    mediaSessionRef,
    unblockAudio,
    followVoice,
    releaseUnblockAudio,
    initMediaSession,
    deinitMediaSession,
  } = useTTSMediaSession({ bookKey });

  // The voice has stopped by itself, as the reader asked. Said once the screen is
  // looked at: he may be asleep, and a voice that stops without a word is a bug.
  const saySleepEnd = (message: string) => {
    const say = () => {
      if (document.visibilityState === 'hidden') return;
      document.removeEventListener('visibilitychange', say);
      eventDispatcher.dispatch('toast', { message, type: 'info', timeout: 6000 });
    };
    document.addEventListener('visibilitychange', say);
    say();
  };

  // Registered once at mount, like the handlers below: only refs and the store.
  const getSleepTimer = () => {
    sleepTimerRef.current ??= new SleepTimer(() => {
      eventDispatcher.dispatch('tts-stop', { bookKey });
      saySleepEnd(_('Sleep timer: the voice has stopped.'));
    }, setSleepState);
    return sleepTimerRef.current;
  };

  // The timer the reader chose counts while the voice reads. It is set again at
  // each listening, until he turns it off.
  const followSleepTimer = (state: 'playing' | 'paused' | 'stopped') => {
    const timer = getSleepTimer();
    if (state === 'stopped') timer.clear();
    else if (state === 'paused') timer.pause();
    else if (timer.armed) timer.run();
    else timer.set(Math.max(0, getViewSettings(bookKey)?.ttsSleepTimer ?? 0), true);
  };

  // « Fin du chapitre »: the controller asks before each paragraph.
  const followChapterEnd = () => {
    const controller = ttsControllerRef.current;
    const view = getView(bookKey);
    if (!controller || !view) return;
    if (getViewSettings(bookKey)?.ttsSleepTimer !== SLEEP_CHAPTER_END) {
      controller.chapterEnds = undefined;
      return;
    }
    controller.chapterEnds = (from, to) => {
      if (!isAnotherChapter(view, from, to)) return false;
      saySleepEnd(_('End of the chapter: the voice has stopped.'));
      return true;
    };
  };

  // Broadcast playback transitions on the app-wide bus so consumers that
  // can't read the hook-local isPlaying flag (RSVP, paragraph mode) can react.
  const emitPlaybackState = (state: 'playing' | 'paused' | 'stopped') => {
    playbackStateRef.current = state;
    followSleepTimer(state);
    eventDispatcher.dispatch('tts-playback-state', { bookKey, state });
    // The iPhone keeps the app awake for a voice that reads, not for one paused
    // long ago (SoundKeeper.swift). Closed by handleStop.
    if (appService?.isIOSApp && state !== 'stopped') {
      invokeUseBackgroundAudio({ enabled: true, reading: state === 'playing' }).catch(() => {});
      followVoice(state === 'playing');
    }
  };

  // A follower (paragraph / RSVP mode) that engages mid-session asks the
  // controller to re-broadcast its current playback state and position, so it
  // can sync immediately instead of waiting for the next word/sentence boundary
  // (or forcing the user to stop and restart TTS inside the mode). Replays only
  // when a session actually exists (playing or paused).
  const handleTTSSyncRequest = (event: CustomEvent) => {
    const detail = event.detail as { bookKey?: string } | undefined;
    if (detail?.bookKey !== bookKey) return;
    const state = playbackStateRef.current;
    if (state !== 'playing' && state !== 'paused') return;
    if (!ttsControllerRef.current) return;
    // Position first, then state: RSVP's 'paused' handler drops following, which
    // would discard a position arriving after it. Position-first lets the
    // follower sync the current word/paragraph before a (possibly paused) state
    // lands. Only the entering mode listens to these events, so the order is
    // deterministic. The live flow (separate emits) is unaffected.
    ttsControllerRef.current.redispatchPosition();
    emitPlaybackState(state);
  };

  const handleTTSForward = async (event: CustomEvent) => {
    const detail = event.detail as { bookKey: string; byMark?: boolean } | undefined;
    if (detail?.bookKey !== bookKey) return;
    const ttsController = ttsControllerRef.current;
    if (ttsController) {
      await ttsController.forward(detail?.byMark ?? false);
    }
  };

  const handleTTSBackward = async (event: CustomEvent) => {
    const detail = event.detail as { bookKey: string; byMark?: boolean } | undefined;
    if (detail?.bookKey !== bookKey) return;
    const ttsController = ttsControllerRef.current;
    if (ttsController) {
      await ttsController.backward(detail?.byMark ?? false);
    }
  };

  const handleTTSHighlightSentence = (event: CustomEvent) => {
    const detail = event.detail as { bookKey: string } | undefined;
    if (detail?.bookKey !== bookKey) return;
    const sentence = ttsControllerRef.current?.getSpokenSentence();
    if (!sentence) return;
    eventDispatcher.dispatch('create-tts-highlight', { bookKey, ...sentence });
  };

  // Set the TTS rate from the app bus. The RSVP overlay is full-screen, so its
  // rate picker can't reach the TTS panel; it dispatches `tts-set-rate` and we
  // reuse the same controller rate-change path the panel uses (handleSetRate,
  // defined below — stop→setRate→start while playing, throttled). Also kept, for
  // every book, like a panel change.
  const handleTTSSetRate = (event: CustomEvent) => {
    const detail = event.detail as { bookKey: string; rate?: number } | undefined;
    if (detail?.bookKey !== bookKey || typeof detail.rate !== 'number') return;
    void saveViewSettings(envConfig, bookKey, 'ttsRate', detail.rate, false, false);
    handleSetRate(detail.rate);
  };

  const handleTTSTogglePlay = async (event: CustomEvent) => {
    const detail = event.detail as { bookKey: string } | undefined;
    if (detail?.bookKey !== bookKey) return;
    const ttsController = ttsControllerRef.current;
    if (!ttsController) return;
    if (ttsController.state === 'playing') {
      setIsPlaying(false);
      setIsPaused(true);
      emitPlaybackState('paused');
      await ttsController.pause();
    } else {
      setIsPlaying(true);
      setIsPaused(false);
      emitPlaybackState('playing');
      if (ttsController.state === 'paused') {
        await ttsController.resume();
      } else {
        await ttsController.start();
      }
    }
  };

  useEffect(() => {
    eventDispatcher.on('tts-speak', handleTTSSpeak);
    eventDispatcher.on('tts-stop', handleTTSStop);
    eventDispatcher.on('tts-forward', handleTTSForward);
    eventDispatcher.on('tts-backward', handleTTSBackward);
    eventDispatcher.on('tts-toggle-play', handleTTSTogglePlay);
    eventDispatcher.on('tts-set-rate', handleTTSSetRate);
    eventDispatcher.on('tts-highlight-sentence', handleTTSHighlightSentence);
    eventDispatcher.on('tts-sync-request', handleTTSSyncRequest);
    return () => {
      eventDispatcher.off('tts-speak', handleTTSSpeak);
      eventDispatcher.off('tts-stop', handleTTSStop);
      eventDispatcher.off('tts-forward', handleTTSForward);
      eventDispatcher.off('tts-backward', handleTTSBackward);
      eventDispatcher.off('tts-toggle-play', handleTTSTogglePlay);
      eventDispatcher.off('tts-set-rate', handleTTSSetRate);
      eventDispatcher.off('tts-highlight-sentence', handleTTSHighlightSentence);
      eventDispatcher.off('tts-sync-request', handleTTSSyncRequest);
      if (ttsControllerRef.current) {
        ttsControllerRef.current.shutdown();
        ttsControllerRef.current = null;
      }
      sleepTimerRef.current?.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Controller event listeners (re-registered when ttsController changes)
  useEffect(() => {
    if (!ttsController || !bookKey) return;
    const bookData = getBookData(bookKey);
    if (!bookData || !bookData.book) return;
    const { title, author, coverImageUrl } = bookData.book;

    // The standard voices could not be reached without an account. Said only when
    // no other voice takes over: a premium voice refused next (401) says it
    // better, and a voice that does read needs no notice at all.
    let needsAuth = false;
    const handleNeedAuth = () => {
      needsAuth = true;
    };

    // The voice engine refused the ACCOUNT (no credit, access denied, quota), or
    // could not be reached at all (status 0). Stop and say so: carrying on only
    // plays the cached sentences and skips every other one — losing the
    // reader's place — which reads as a broken app rather than a dead engine.
    const handleEngineDown = (e: Event) => {
      const { engine, status } = (e as CustomEvent).detail || {};
      // Premium voices (Fish Audio) are a Plus feature on the web: the server
      // answers 402 once a free reader's monthly taste is used, 429 once a
      // subscriber's monthly hours are, and 401 to a reader not signed in.
      if (engine === 'Fish Audio') {
        if (status === 402) mesurer('quota_voix');
        // The reading never stops for this (22 Nov 2026, "the person must be able
        // to use the voices for free, but understand that Plus is much better"):
        // it goes on at once with the free standard voice, as the translation goes
        // on in standard translation, and the toast says what Plus would give.
        // On the site the Plus window says it instead (29 Nov 2026), once a day,
        // naming the voice that was reading.
        const fenetrePlus = status === 402 && peutOffrirPlus('voix');
        if (fenetrePlus) {
          const controller = ttsControllerRef.current;
          const lang = controller?.getSpeakingLang() || '';
          void (controller ? controller.getVoiceIdForLang(lang) : Promise.resolve(''))
            .catch(() => '')
            .then((id) =>
              offrirPlus({
                raison: 'voix',
                voix: prenomVoix(FISH_AUDIO_VOICES.find((v) => v.id === id)?.name),
              }),
            );
        }
        const announce = (message: string) => {
          if (fenetrePlus) return;
          eventDispatcher.dispatch('toast', { message, type: 'info', timeout: 10000 });
        };
        // Out of the engine's own call stack, the same way the voice menu
        // switches voices while reading (handleSetVoice).
        setTimeout(async () => {
          const controller = ttsControllerRef.current;
          if (!controller) return;
          const lang = controller.getSpeakingLang() || '';
          // The premium voice the reader picked himself stays his choice: it was
          // replaced for good by this switch. Refused for the month, it is not
          // asked again, nor announced again, at every listening.
          const refused = status === 401 || status === 402 || status === 429;
          const picked = TTSUtils.getPreferredClient() === controller.ttsFishClient.name;
          if (picked && refused) rememberPremiumRefusal(premiumAccount());
          try {
            const standardVoice = await controller.getStandardVoiceId(lang);
            if (!standardVoice) {
              // Some phones have no voice of their own in this browser (the one
              // inside TikTok on Android): « reading goes on » was said there, and
              // nothing was read.
              announce(
                status === 401
                  ? _('Sign in to listen: this device has no voice of its own here.')
                  : _(
                      'The premium voice is unavailable, and this device has no voice of its own here: reading stopped.',
                    ),
              );
              eventDispatcher.dispatch('tts-stop', { bookKey });
              return;
            }
            announce(
              status === 402
                ? _(
                    'Your free taste of the premium voices is over for this month: reading goes on with the standard voice. Go Plus to listen with the premium voices.',
                  )
                : status === 429
                  ? _(
                      'Your premium voice hours for this month are used: reading goes on with the standard voice.',
                    )
                  : status === 401
                    ? _(
                        'Sign in to listen with a premium voice: reading goes on with the standard voice.',
                      )
                    : _(
                        'The premium voice is unavailable right now: reading goes on with the standard voice.',
                      ),
            );
            await controller.stop();
            await controller.setVoice(standardVoice, lang, { keep: refused && !picked });
            await controller.start();
            eventDispatcher.dispatch('tts-voice-changed', { bookKey });
          } catch (err) {
            console.warn('Switch to the standard voice failed, reading stopped:', err);
            eventDispatcher.dispatch('tts-stop', { bookKey });
          }
        }, 0);
        return;
      }
      const reason =
        status === 0
          ? _('connection lost')
          : status === 402
            ? _('no credit left')
            : status === 429
              ? _('quota exceeded')
              : _('access refused');
      eventDispatcher.dispatch('toast', {
        message: needsAuth
          ? _('Please log in to use advanced TTS features')
          : _('{{engine}} voice unavailable ({{reason}}). Reading stopped.', {
              engine: engine || 'TTS',
              reason,
            }),
        type: needsAuth ? 'info' : 'error',
        timeout: 10000,
      });
      // Same path as the Stop button, so every piece of state is unwound the
      // way it already is for a deliberate stop.
      eventDispatcher.dispatch('tts-stop', { bookKey });
    };

    const handleSpeakMark = (e: Event) => {
      sleepTimerRef.current?.check();
      const progress = getProgress(bookKey);
      const viewSettings = getViewSettings(bookKey);
      const { sectionLabel } = progress || {};
      const mark = (e as CustomEvent<TTSMark>).detail;
      const ttsMediaMetadata = viewSettings?.ttsMediaMetadata ?? 'sentence';

      const metadata = buildTTSMediaMetadata({
        markText: mark?.text || '',
        markName: mark?.name || '',
        sectionLabel: sectionLabel || '',
        title,
        author,
        ttsMediaMetadata,
        previousSectionLabel: previousSectionLabelRef.current,
      });

      if (ttsMediaMetadata === 'chapter') {
        previousSectionLabelRef.current = sectionLabel;
      }

      if (metadata.shouldUpdate && mediaSessionRef.current) {
        const mediaSession = mediaSessionRef.current;
        if (mediaSession instanceof TauriMediaSession) {
          mediaSession.updateMetadata({
            title: metadata.title,
            artist: metadata.artist,
            album: metadata.album,
            artwork: '',
          });
        } else {
          mediaSession.metadata = new MediaMetadata({
            title: metadata.title,
            artist: metadata.artist,
            album: metadata.album,
            artwork: [{ src: coverImageUrl || '/icon.png', sizes: '512x512', type: 'image/png' }],
          });
        }
      }
    };

    const handleHighlightMark = (e: Event) => {
      const { cfi } = (e as CustomEvent<{ cfi: string }>).detail;
      const view = getView(bookKey);
      const progress = getProgress(bookKey);
      const viewSettings = getViewSettings(bookKey);
      const { location } = progress || {};
      if (!cfi || !view || !location || !viewSettings) return;

      viewSettings.ttsLocation = cfi;
      setViewSettings(bookKey, viewSettings);

      // Re-arm following when TTS advances onto the page the user is currently
      // viewing. Without this, `followingTTSLocationRef` latches false forever
      // (the clearing effect only runs on `progress` changes, and with following
      // off the page never turns, so progress never changes) — the view freezes
      // while audio marches across pages. If the user had scrolled away, the new
      // sentence's cfi won't be in their visible `location`, so we don't yank
      // them back.
      if (isCfiInLocation(cfi, location)) {
        followingTTSLocationRef.current = true;
        setShowBackToCurrentTTSLocation(false);
      }

      const hlContents = view.renderer.getContents();
      const hlPrimaryIdx = view.renderer.primaryIndex;
      const { doc, index: viewSectionIndex } = (hlContents.find((x) => x.index === hlPrimaryIdx) ??
        hlContents[0]) as {
        doc: Document;
        index?: number;
      };

      const { anchor, index: ttsSectionIndex } = view.resolveCFI(cfi);
      if (viewSectionIndex !== ttsSectionIndex) {
        // TTS crossed into a new section before the view caught up. The
        // `await onSectionChange` path in TTSController fires renderer.goTo
        // via handleSectionChange, but the new paginator's #goTo can resolve
        // before the visible page actually flips when the target section is
        // already preloaded as an adjacent view — leaving the user stuck on
        // the last page of the previous chapter while audio continues. Drive
        // navigation from the highlight cfi directly, stamping the timestamp
        // so the "back-to-TTS" button stays suppressed while progress.location
        // catches up. Skip only when the user is actively selecting text.
        if (hlContents.some(({ doc }) => (doc.getSelection()?.toString().length ?? 0) > 0)) {
          return;
        }
        sectionChangingTimestampRef.current = Date.now();
        followingTTSLocationRef.current = true;
        view.goTo?.(cfi);
        return;
      }

      if (!followingTTSLocationRef.current) return;

      if (hlContents.some(({ doc }) => (doc.getSelection()?.toString().length ?? 0) > 0)) {
        return;
      }

      const range = anchor(doc);
      if (!view.renderer.scrolled) {
        view.renderer.scrollToAnchor?.(range);
      } else {
        const rect = range.getBoundingClientRect();
        const { start, end, sideProp } = view.renderer;
        const rangeTop = rect[sideProp === 'height' ? 'y' : 'x'];
        const rangeBottom = rangeTop + rect[sideProp === 'height' ? 'height' : 'width'];

        const showHeader = viewSettings.showHeader;
        const showFooter = viewSettings.showFooter;
        const headerScrollOverlap = showHeader ? viewSettings.marginTopPx : 0;
        const footerScrollOverlap = showFooter ? viewSettings.marginBottomPx : 0;
        const scrollingOverlap = viewSettings.scrollingOverlap;
        const outOfView =
          rangeBottom > end - footerScrollOverlap - scrollingOverlap ||
          rangeTop < start + headerScrollOverlap + scrollingOverlap;
        if (outOfView) {
          view.renderer.scrollToAnchor?.(range);
        }
      }
    };

    // Word-level page following: turn the page as soon as the spoken word
    // moves off the visible page, instead of waiting for the next sentence's
    // mark. Only navigates when the word is outside the visible range, so
    // on-page words don't trigger relocations.
    const handleHighlightWord = (e: Event) => {
      const { cfi } = (e as CustomEvent<{ cfi: string }>).detail;
      const view = getView(bookKey);
      if (!cfi || !view || !followingTTSLocationRef.current) return;

      const hlContents = view.renderer.getContents();
      const hlPrimaryIdx = view.renderer.primaryIndex;
      const { doc, index: viewSectionIndex } = (hlContents.find((x) => x.index === hlPrimaryIdx) ??
        hlContents[0]) as { doc: Document; index?: number };

      const { anchor, index: ttsSectionIndex } = view.resolveCFI(cfi);
      // Cross-section navigation is driven by the sentence-level mark handler.
      if (viewSectionIndex !== ttsSectionIndex) return;
      if (hlContents.some(({ doc }) => (doc.getSelection()?.toString().length ?? 0) > 0)) return;

      const wordRange = anchor(doc);
      // The view's own last relocation, set synchronously on every page turn.
      // The store's progress is committed on the next animation frame, which
      // never comes while the screen is off: there, every spoken word looked
      // "ahead" of the stale page and re-issued the same page turn, about three
      // times a second (measured in a non-rendering browser, Oct 2026).
      const visibleRange = (view.lastLocation?.range ?? getProgress(bookKey)?.range) as
        | Range
        | undefined;
      if (!wordRange || !visibleRange) return;

      try {
        const ahead = wordRange.compareBoundaryPoints(Range.END_TO_START, visibleRange) > 0;
        const behind = wordRange.compareBoundaryPoints(Range.START_TO_END, visibleRange) < 0;
        if (ahead || behind) {
          view.renderer.scrollToAnchor?.(wordRange);
        }
      } catch {
        // Ranges may briefly belong to different documents during a section
        // change; the mark handler takes over in that case.
      }
    };

    // Republish the controller's canonical position signal onto the app-wide
    // bus so paragraph mode + RSVP can follow TTS without touching the
    // controller. This MUST be its own listener: handleHighlightMark /
    // handleHighlightWord early-return on following-suppression and text
    // selection, which would silently stop the modes from following. The
    // forward fires on every controller 'tts-position', gated only by the
    // listener's lifecycle (it exists only while the controller does).
    const handlePosition = (e: Event) => {
      eventDispatcher.dispatch('tts-position', {
        bookKey,
        ...(e as CustomEvent).detail,
      });
    };

    // Forward the "minutes d'avance" (banked-ahead) signal onto the app bus so
    // the TTS bar can show how much audio is pre-downloaded ahead of the playhead.
    const handleBankedAhead = (e: Event) => {
      eventDispatcher.dispatch('tts-banked-ahead', {
        bookKey,
        ...(e as CustomEvent).detail,
      });
    };

    // Session really over (end of book / a safety cap tripped). Route through
    // handleStop rather than a bespoke reset: it is the existing "session over"
    // path, is null-controller safe, and is what also emits
    // tts-playback-state 'stopped', deinits the media session and releases the
    // iOS background-audio session.
    const handleEnded = () => {
      void handleStop(bookKey);
    };

    // Reading both languages, the controller stopped on a paragraph without
    // its French (it reads both or nothing): show it paused, and say why.
    // Play reads that paragraph again.
    const handleTranslationMissing = () => {
      setIsPlaying(false);
      setIsPaused(true);
      emitPlaybackState('paused');
      const mediaSession = mediaSessionRef.current;
      if (mediaSession instanceof TauriMediaSession) {
        void mediaSession.updatePlaybackState({ playing: false });
      } else if (mediaSession) {
        mediaSession.playbackState = 'paused';
      }
      eventDispatcher.dispatch('toast', {
        message: _('No translation for this paragraph yet. Reading paused.'),
        type: 'info',
        timeout: 6000,
      });
    };

    ttsController.addEventListener('tts-ended', handleEnded);
    ttsController.addEventListener('tts-translation-missing', handleTranslationMissing);
    ttsController.addEventListener('tts-need-auth', handleNeedAuth);
    ttsController.addEventListener('tts-engine-down', handleEngineDown);
    ttsController.addEventListener('tts-speak-mark', handleSpeakMark);
    ttsController.addEventListener('tts-highlight-mark', handleHighlightMark);
    ttsController.addEventListener('tts-highlight-word', handleHighlightWord);
    ttsController.addEventListener('tts-position', handlePosition);
    ttsController.addEventListener('tts-banked-ahead', handleBankedAhead);
    return () => {
      ttsController.removeEventListener('tts-ended', handleEnded);
      ttsController.removeEventListener('tts-translation-missing', handleTranslationMissing);
      ttsController.removeEventListener('tts-need-auth', handleNeedAuth);
      ttsController.removeEventListener('tts-engine-down', handleEngineDown);
      ttsController.removeEventListener('tts-speak-mark', handleSpeakMark);
      ttsController.removeEventListener('tts-highlight-mark', handleHighlightMark);
      ttsController.removeEventListener('tts-highlight-word', handleHighlightWord);
      ttsController.removeEventListener('tts-position', handlePosition);
      ttsController.removeEventListener('tts-banked-ahead', handleBankedAhead);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ttsController, bookKey]);

  // Location tracking — re-highlight when progress changes.
  // Reactive subscription via readerProgressStore so the effect below
  // re-runs on page turns without dragging in the whole readerStore.
  const progress = useBookProgress(bookKey);
  useEffect(() => {
    const ttsController = ttsControllerRef.current;
    if (!ttsController) return;

    const viewSettings = getViewSettings(bookKey);
    const ttsLocation = viewSettings?.ttsLocation;
    const { location } = progress || {};
    if (!location || !ttsLocation) return;

    // Check the actual highlighted position against the view. During
    // word-by-word playback the word can sit on a different page than the
    // sentence's ttsLocation (a sentence spanning a page break), so the word
    // position is the correct reference — otherwise the back-to-TTS button
    // wrongly appears after the view follows the word onto the next page.
    const highlightCfi = ttsController.getCurrentHighlightCfi() ?? ttsLocation;
    if (isCfiInLocation(highlightCfi, location)) {
      setShowBackToCurrentTTSLocation(false);
      // Word-aware re-apply: re-draws the current word during word-by-word
      // playback instead of redrawing the whole sentence over it.
      ttsController.reapplyCurrentHighlight();
    } else {
      const msSinceSectionChange = Date.now() - sectionChangingTimestampRef.current;
      if (msSinceSectionChange < 2000) return;
      setShowBackToCurrentTTSLocation(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress]);

  // Location tracking — keep followingTTSLocationRef in sync with showBackToCurrentTTSLocation
  useEffect(() => {
    if (showBackToCurrentTTSLocation) {
      followingTTSLocationRef.current = false;
    } else {
      followingTTSLocationRef.current = true;
    }
  }, [showBackToCurrentTTSLocation]);

  // Location tracking — handleBackToCurrentTTSLocation
  const handleBackToCurrentTTSLocation = () => {
    const view = getView(bookKey);
    const viewSettings = getViewSettings(bookKey);
    const ttsLocation = viewSettings?.ttsLocation;
    if (!view || !ttsLocation) return;

    const resolved = view.resolveNavigation(ttsLocation);
    view.renderer.goTo?.(resolved);
  };

  const viewSettings = getViewSettings(bookKey);
  const bookData = getBookData(bookKey);
  const ttsTime = useMemo(() => {
    const rate = viewSettings?.ttsRate ?? 1;
    return estimateTTSTime(progress, rate);
  }, [progress, viewSettings?.ttsRate]);
  // How far the page is in its chapter: the player's line.
  const line = useMemo(
    () => chapterLine(getView(bookKey), progress, bookData?.isFixedLayout),
    [bookKey, getView, progress, bookData?.isFixedLayout],
  );

  const getTTSTargetLang = useCallback((): string | null => {
    const vs = getViewSettings(bookKey);
    const ttsReadAloudText = vs?.ttsReadAloudText;
    if (vs?.translationEnabled && ttsReadAloudText === 'translated') {
      return vs?.translateTargetLang || getLocale();
    } else if (vs?.translationEnabled && ttsReadAloudText === 'source') {
      return bookData?.book?.primaryLanguage || '';
    }
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    bookKey,
    getBookData,
    getViewSettings,
    viewSettings?.translationEnabled,
    viewSettings?.ttsReadAloudText,
    viewSettings?.translateTargetLang,
  ]);

  useEffect(() => {
    // Don't clobber a known-good target language with '' just because
    // viewSettings is transiently unavailable (it is undefined for a tick while
    // a book's view initialises). getTTSTargetLang() returns null BOTH for
    // "translation is off" and for "I don't know yet" — only the first should
    // reach the controller. When it leaked, #preprocessSSML stopped filtering by
    // language, so banking generated the ENGLISH source as well as the French
    // (seen in the server log: both languages banked for the same sentences) —
    // wasted GPU on audio playback can never look up.
    if (!getViewSettings(bookKey)) return;
    ttsControllerRef.current?.setTargetLang(getTTSTargetLang() || '');
  }, [getTTSTargetLang]);

  // SSML preprocessing
  const transformCtx: TransformContext = useMemo(
    () => ({
      bookKey,
      viewSettings: getViewSettings(bookKey)!,
      userLocale: getLocale(),
      isFixedLayout: bookData?.isFixedLayout || false,
      content: '',
      transformers: [],
      reversePunctuationTransform: true,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const preprocessSSMLForTTS = useCallback(
    async (ssml: string) => {
      const rules = getMergedRules(bookKey);
      const viewSettings = getViewSettings(bookKey)!;
      const ttsOnlyRules = rules.filter(
        (rule) =>
          rule.enabled && rule.onlyForTTS && (rule.scope === 'book' || rule.scope === 'library'),
      );
      if (ttsOnlyRules.length === 0) return ssml;

      transformCtx['content'] = ssml;
      transformCtx['viewSettings'] = viewSettings;
      ssml = await proofreadTransformer.transform(transformCtx, {
        docType: 'text/xml',
        onlyForTTS: true,
      });
      return ssml;
    },
    [bookKey, getMergedRules, getViewSettings, transformCtx],
  );

  // Section change callback
  const handleSectionChange = useCallback(
    async (sectionIndex: number) => {
      const view = getView(bookKey);
      const sections = view?.book.sections;
      if (!sections || sectionIndex < 0 || sectionIndex >= sections.length) return;
      sectionChangingTimestampRef.current = Date.now();
      // TTS advancing into a new chapter IS the reason to move the view. This
      // used to early-return when the user had scrolled away from the narration,
      // so the view never navigated and #initTTSForSection bound TTS to a
      // DETACHED createDocument() the translation injector can never reach —
      // every paragraph of that chapter filtered to empty and was skipped (a
      // whole chapter of silence). handleHighlightMark's cross-section branch
      // already re-arms following unconditionally; this was the outlier.
      followingTTSLocationRef.current = true;
      const resolved = view.resolveNavigation(sectionIndex);
      // Await so TTSController's `await onSectionChange` doesn't proceed to
      // speak the new section before the view has finished navigating to it.
      await view.renderer.goTo?.(resolved);
    },
    [bookKey, getView],
  );

  // TTS highlight options
  const getTTSHighlightOptions = useCallback(
    (ttsHighlightOptions: TTSHighlightOptions, isEink: boolean) => {
      const einkBgColor = isDarkMode ? '#000000' : '#ffffff';
      const color = isEink ? einkBgColor : ttsHighlightOptions.color;
      return {
        ...ttsHighlightOptions,
        color,
      };
    },
    [isDarkMode],
  );

  useEffect(() => {
    const ttsHighlightOptions = viewSettings?.ttsHighlightOptions;
    if (ttsControllerRef.current && ttsHighlightOptions) {
      ttsControllerRef.current.updateHighlightOptions(
        getTTSHighlightOptions(ttsHighlightOptions, viewSettings!.isEink),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewSettings?.ttsHighlightOptions, viewSettings?.isEink, getTTSHighlightOptions]);

  useEffect(() => {
    if (ttsControllerRef.current && viewSettings?.ttsHighlightGranularity) {
      ttsControllerRef.current.setHighlightGranularity(viewSettings.ttsHighlightGranularity);
    }
  }, [viewSettings?.ttsHighlightGranularity]);

  // handleStop (defined before handleTTSSpeak/handleTTSStop which reference it)
  const handleStop = useCallback(
    async (bookKey: string) => {
      const ttsController = ttsControllerRef.current;
      // Reset all UI/session state up front — including the TTS toggle
      // (ttsEnabled) and indicator that color the TTS icon — so disabling TTS
      // always takes effect immediately. The teardown below is best-effort and
      // must never block or skip these resets if it hangs or throws, which was
      // observed with iOS system TTS (Edge TTS was unaffected). See #4676.
      ttsControllerRef.current = null;
      setTtsController(null);
      // Stopped while the voice was still on its way: that start is over, and a
      // new one may begin at once.
      startIdRef.current++;
      isStartingTTSRef.current = false;
      setIsPlaying(false);
      emitPlaybackState('stopped');
      onRequestHidePanel?.();
      setShowIndicator(false);
      setShowBackToCurrentTTSLocation(false);
      previousSectionLabelRef.current = undefined;
      setTTSEnabled(bookKey, false);
      getView(bookKey)?.deselect();
      if (appService?.isMobile) {
        releaseUnblockAudio();
      }

      // Tear down the controller, the lock-screen media session, and the
      // background-audio session best-effort and IN PARALLEL. The controller's
      // own shutdown can stall on iOS system TTS, and it must NOT gate the media
      // session / background-audio teardown — otherwise the lock-screen Now
      // Playing keeps running after TTS is disabled (Edge TTS was unaffected
      // because it never hits the stalling native path). See #4676.
      await Promise.all([
        ttsController
          ? Promise.resolve()
              .then(() => ttsController.shutdown())
              .catch((error) => console.warn('TTS shutdown failed:', error))
          : Promise.resolve(),
        appService?.isIOSApp
          ? invokeUseBackgroundAudio({ enabled: false }).catch(() => {})
          : Promise.resolve(),
        deinitMediaSession().catch(() => {}),
      ]);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [appService],
  );

  // handleTTSSpeak / handleTTSStop (plain functions, registered once at mount via closure)
  const handleTTSSpeak = async (event: CustomEvent) => {
    const { bookKey: ttsBookKey, range, index, oneTime = false } = event.detail;
    if (bookKey !== ttsBookKey) return;
    mesurer('ecoute_lancee');
    // Guard against concurrent starts (e.g. rapid double-clicks on the TTS
    // icon). Without this, both invocations race past the `await`s below and
    // end up creating two TTSController instances that speak simultaneously.
    if (isStartingTTSRef.current) return;
    isStartingTTSRef.current = true;
    const startId = ++startIdRef.current;
    const stopped = () => startIdRef.current !== startId;

    try {
      const view = getView(bookKey);
      const progress = getProgress(bookKey);
      const viewSettings = getViewSettings(bookKey);
      const bookData = getBookData(bookKey);
      const { location } = progress || {};
      if (!view || !progress || !viewSettings || !bookData || !bookData.book) return;
      const ttsSpeakRange = range as Range | null;
      let ttsFromRange = ttsSpeakRange;
      let ttsFromIndex = typeof index === 'number' ? index : null;
      if (!ttsFromRange && viewSettings.ttsLocation) {
        const ttsCfi = viewSettings.ttsLocation;
        if (isCfiInLocation(ttsCfi, location)) {
          const { index, anchor } = view.resolveCFI(ttsCfi);
          const { doc } = view.renderer.getContents().find((x) => x.index === index) || {};
          if (doc) {
            ttsFromRange = anchor(doc);
            ttsFromIndex = index;
          }
        }
      }

      // Section index 0 is valid (first chapter); `!ttsFromIndex` wrongly
      // treated it as "unset" and overwrote it with progress.index.
      if (ttsFromIndex == null) {
        ttsFromIndex = progress.index;
      }

      if (!ttsFromRange && !bookData.isFixedLayout) {
        ttsFromRange = progress.range;
      }

      const currentSection = view.renderer.getContents().find((x) => x.index === ttsFromIndex);
      if (ttsFromRange && currentSection) {
        const ttsLocation = view.getCFI(currentSection?.index || 0, ttsFromRange);
        viewSettings.ttsLocation = ttsLocation;
        setViewSettings(bookKey, viewSettings);
        if (isCfiInLocation(ttsLocation, location)) {
          setShowBackToCurrentTTSLocation(false);
        }
      }

      let primaryLang = bookData.book.primaryLanguage;
      // Asked now, answered by the time the voices are ready, like the next one.
      const pagesLang =
        bookData.book.format === 'PDF' && bookData.isFixedLayout
          ? pdfPagesLanguage(view.book.sections, ttsFromIndex).catch(() => '')
          : '';
      // One of our books, and no voice chosen for it in the voice panel
      // (viewSettings.ttsVoice): read with the voice its shared audio is made
      // in (TTSController.readWithSharedBookVoice). French books only: that
      // audio is their own French text.
      // Asked now, answered by the time the voices are ready.
      // « It Works » heard in French only: its French is ours too (« Ça marche »'s
      // words, the same for every reader), free in Claire and Mathieu.
      const ttsLang = getTTSTargetLang();
      const ourBook = !(FISH_VOICE_BY_DEFAULT && !viewSettings.ttsVoice)
        ? Promise.resolve(false)
        : isSameLang(primaryLang, 'fr')
          ? isOurBook(bookData.book.hash).catch(() => false)
          : !isSameLang(primaryLang, 'fr') && isSameLang(ttsLang, 'fr')
            ? hasOurTranslation(bookData.book.hash).catch(() => false)
            : Promise.resolve(false);

      if (ttsControllerRef.current) {
        // AWAIT a real shutdown, not a fire-and-forget stop(). stop() leaves the
        // old controller alive: its #prefetchAbortController (aborted only in
        // shutdown) keeps banking next-chapter audio against the single GPU
        // while the new book tries to speak, and its two <audio> elements plus
        // up to 128 un-revoked blob URLs leak. Order matters: shutdown() sets
        // view.tts = null and clears the highlighter on the SAME FoliateView the
        // new controller is about to use, so letting it land later would race
        // initViewTTS and silently kill the fresh session.
        const previous = ttsControllerRef.current;
        ttsControllerRef.current = null;
        await previous.shutdown().catch(() => {});
      }

      try {
        if (appService?.isIOSApp) {
          await invokeUseBackgroundAudio({ enabled: true });
        }
        if (appService?.isMobile) {
          unblockAudio();
        }
        await initMediaSession();
        setTtsClientsInitialized(false);

        setShowIndicator(true);
        const ttsController = new TTSController(
          appService,
          view,
          !!user?.id,
          preprocessSSMLForTTS,
          handleSectionChange,
        );
        ttsControllerRef.current = ttsController;
        setTtsController(ttsController);

        // Cross-chapter prefetch dependency: batch-translate raw paragraph
        // texts through the SAME provider + cache the reader's injector uses,
        // so at the chapter flip translateElement cache-hits instantly. Returns
        // the final (polished) strings for audio pre-generation, or null when
        // translation is disabled/unavailable.
        ttsController.prefetchTranslations = async (texts: string[]) => {
          try {
            const vs = getViewSettings(bookKey);
            if (!vs?.translationEnabled) return null;
            const token = localStorage.getItem('token');
            // The provider the reader's own translations actually use: the
            // configured one when usable, else the first available (DeepL needs
            // a Readest account; taken as-is it failed every prefetch).
            const translator = resolveTranslator(vs.translationProvider || 'deepl', !!token);
            if (!translator) return null;
            const provider = translator.name as TranslatorName;
            const sourceLang = 'AUTO';
            const targetLang = vs.translateTargetLang || getLocale();
            const processed = preprocessTranslations(texts);
            const results: (string | null)[] = new Array<string | null>(processed.length).fill(
              null,
            );
            // Our own French (« It Works » in « Ça marche »'s words), as the page
            // shows it: without polish, nothing paid (services/translators/ourTranslations).
            await ourTranslationsReady();
            const ours = processed.map((t, i) =>
              t.trim()
                ? (ourTranslationOf(texts[i], targetLang) ?? ourTranslationOf(t, targetLang))
                : undefined,
            );
            const missing: { idx: number; text: string }[] = [];
            for (let i = 0; i < processed.length; i++) {
              const t = processed[i]!;
              if (!t.trim() || ours[i]) continue;
              const cached = await getFromCache(t, sourceLang, targetLang, provider);
              if (cached) results[i] = cached;
              else missing.push({ idx: i, text: t });
            }
            if (missing.length > 0) {
              const out = await translator.translate(
                missing.map((m) => m.text),
                sourceLang,
                targetLang,
                token,
                false,
              );
              await Promise.all(
                missing.map(async (m, j) => {
                  const tr = out[j] || '';
                  if (tr) {
                    results[m.idx] = tr;
                    await storeInCache(m.text, tr, sourceLang, targetLang, provider);
                  }
                }),
              );
            }
            // The injector renders polish(cached) with the reader's corrections
            // applied — return the same final form so pre-generated audio keys
            // match the spoken text exactly.
            const rules = getCorrectionRules(vs.proofreadRules);
            return results.map((r, i) => {
              const own = ours[i];
              if (own) return applyRulesToText(own, rules);
              return r ? applyRulesToText(polish([r], targetLang)[0] ?? r, rules) : null;
            });
          } catch (err) {
            console.warn('[TTS] prefetch translation failed', err);
            return null;
          }
        };

        // Reading both languages, the voice asks the reader's translator for
        // the paragraphs it is about to read (TTSController#bringTranslation):
        // with the screen off, the translator saw no new page.
        ttsController.bothLanguagesTarget = () => {
          const vs = getViewSettings(bookKey);
          if (!vs?.translationEnabled) return '';
          if (vs.ttsReadAloudText === 'translated' || vs.ttsReadAloudText === 'source') return '';
          return vs.translateTargetLang || getLocale();
        };
        ttsController.rewriting = () => {
          const vs = getViewSettings(bookKey);
          return !!vs?.translationEnabled && vs.translationProvider === 'ai-rewrite';
        };
        ttsController.translateBlocks = (elements, now) =>
          eventDispatcher.dispatch('translate-blocks', { bookKey, elements, now });

        followChapterEnd();

        await ttsController.init();
        if (stopped()) {
          // What it opened after the stop is closed too, unless another reading
          // has the page by now.
          if (!ttsControllerRef.current) await ttsController.shutdown().catch(() => {});
          return;
        }
        const sharedVoice = (await ourBook) && (await ttsController.readWithSharedBookVoice());
        // The premium voice he picked is refused for now: straight to the
        // standard one, without a word (handleEngineDown said it once).
        if (
          !sharedVoice &&
          ttsController.ttsClient === ttsController.ttsFishClient &&
          isPremiumRefused(premiumAccount())
        ) {
          const spoken = ttsLang || primaryLang || 'en';
          const standardVoice = await ttsController.getStandardVoiceId(spoken);
          if (standardVoice) await ttsController.setVoice(standardVoice, spoken, { keep: false });
        }
        await ttsController.initViewTTS(ttsFromIndex);
        primaryLang = (await pagesLang) || primaryLang;
        ttsController.updateHighlightOptions(
          getTTSHighlightOptions(viewSettings.ttsHighlightOptions, viewSettings.isEink),
        );
        // Default MUST match DEFAULT_VIEW_SETTINGS ('sentence'). It said 'word'
        // here, so a book whose settings predate the field silently re-armed the
        // synthetic word karaoke — defeating the sentence-highlight default.
        ttsController.setHighlightGranularity(viewSettings.ttsHighlightGranularity ?? 'sentence');
        const ssml =
          oneTime && ttsSpeakRange
            ? genSSMLRaw(ttsSpeakRange.toString().trim())
            : await ttsController.wordsFrom(ttsFromRange);
        if (stopped()) return;
        // A comic, a scanned PDF: said, instead of an icon moving over silence.
        if (!ssml) throw new Error('No words to read aloud from here on');
        const lang = parseSSMLLang(ssml, primaryLang) || 'en';
        setIsPlaying(true);
        emitPlaybackState('playing');
        setTtsLang(lang);

        ttsController.setLang(lang);
        ttsController.setRate(viewSettings.ttsRate);
        // Target lang MUST be set before speak(): the first utterance's
        // preprocessing reads it, and relying on await-suspension ordering to
        // sneak it in afterwards is fragile (risked reading the source lang).
        ttsController.setTargetLang(getTTSTargetLang() || '');
        ttsController.speak(ssml, oneTime, () => handleStop(bookKey));
        setTtsClientsInitialized(true);
        setTTSEnabled(bookKey, true);
      } catch (error) {
        console.error(error);
        if (stopped()) return;
        eventDispatcher.dispatch('toast', {
          message: _('TTS not supported for this document'),
          type: 'error',
        });
        // The icon and the panel go with the voice that did not come.
        await handleStop(bookKey);
      }
    } finally {
      if (!stopped()) isStartingTTSRef.current = false;
    }
  };

  const handleTTSStop = async (event: CustomEvent) => {
    const { bookKey: ttsBookKey } = event.detail;
    if (bookKey !== ttsBookKey) return;
    if (ttsControllerRef.current) {
      handleStop(bookKey);
      return;
    }
    // No controller, but ttsEnabled lives in the store keyed by book and
    // SURVIVES the component remount, while ttsControllerRef dies with it.
    // Once those two cross (flag true, ref null — a viewer recreate, or a start
    // that lost its race) the footer button, which decides purely from
    // ttsEnabled, dispatched 'tts-stop' into this no-op forever: the icon stayed
    // lit, nothing played, and TTS could never be started again for that book.
    // Always repair the flag.
    setTTSEnabled(bookKey, false);
    setShowIndicator(false);
    emitPlaybackState('stopped');
  };

  // Playback callbacks
  const handleTogglePlay = useCallback(async () => {
    const ttsController = ttsControllerRef.current;
    if (!ttsController) return;

    if (isPlaying) {
      setIsPlaying(false);
      setIsPaused(true);
      emitPlaybackState('paused');
      await ttsController.pause();
    } else if (isPaused) {
      setIsPlaying(true);
      setIsPaused(false);
      emitPlaybackState('playing');
      // start for forward/backward/setvoice-paused
      // set rate don't pause the tts
      if (ttsController.state === 'paused') {
        await ttsController.resume();
      } else {
        await ttsController.start();
      }
    }

    if (mediaSessionRef.current) {
      const mediaSession = mediaSessionRef.current;
      if (mediaSession instanceof TauriMediaSession) {
        await mediaSession.updatePlaybackState({ playing: !isPlaying });
      } else {
        mediaSession.playbackState = isPlaying ? 'paused' : 'playing';
      }
    }
  }, [isPlaying, isPaused, mediaSessionRef]);

  const handleBackward = useCallback(async (byMark = false) => {
    const ttsController = ttsControllerRef.current;
    if (ttsController) {
      await ttsController.backward(byMark);
    }
  }, []);

  const handleForward = useCallback(async (byMark = false) => {
    const ttsController = ttsControllerRef.current;
    if (ttsController) {
      await ttsController.forward(byMark);
    }
  }, []);

  const handlePause = useCallback(async () => {
    const ttsController = ttsControllerRef.current;
    if (ttsController) {
      setIsPlaying(false);
      setIsPaused(true);
      emitPlaybackState('paused');
      await ttsController.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rate/voice/timeout/bar controls
  // rate range: 0.5 - 3, 1.0 is normal speed
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const restartWithRate = useCallback(
    throttle(async (rate: number) => {
      const ttsController = ttsControllerRef.current;
      if (ttsController) {
        if (ttsController.state === 'playing') {
          await ttsController.stop();
          await ttsController.setRate(rate);
          await ttsController.start();
        } else {
          await ttsController.setRate(rate);
        }
      }
    }, 3000),
    [],
  );
  // An engine that changes the speed of the sentence being read (Fish) gets it
  // at once; the others restart the sentence, at most every 3 s.
  const handleSetRate = useCallback(
    (rate: number) => {
      if (ttsControllerRef.current?.setRateLive(rate)) return;
      restartWithRate(rate);
    },
    [restartWithRate],
  );

  const handleSetLangVolume = useCallback((lang: string, volume: number) => {
    if (ttsControllerRef.current) ttsControllerRef.current.setLangVolume(lang, volume);
    else TTSUtils.setLangVolume(lang, volume);
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const handleSetVoice = useCallback(
    throttle(async (voice: string, lang: string) => {
      const ttsController = ttsControllerRef.current;
      if (ttsController) {
        // Asked for by hand: the server is asked again, and says no again if need be.
        forgetPremiumRefusal();
        if (ttsController.state === 'playing') {
          await ttsController.stop();
          await ttsController.setVoice(voice, lang);
          await ttsController.start();
        } else {
          await ttsController.setVoice(voice, lang);
        }
        // The voice menu shows one choice per language; a voice of another
        // engine changes the others too, so it asks again.
        eventDispatcher.dispatch('tts-voice-changed', { bookKey });
      }
    }, 3000),
    [],
  );

  const handleGetVoices = async (lang: string): Promise<TTSVoicesGroup[]> => {
    const ttsController = ttsControllerRef.current;
    if (ttsController) {
      return ttsController.getVoices(lang);
    }
    return [];
  };

  const handleGetVoiceIdForLang = async (lang: string): Promise<string> => {
    const ttsController = ttsControllerRef.current;
    if (ttsController) {
      return ttsController.getVoiceIdForLang(lang);
    }
    return '';
  };

  // 0 for none, -1 for the end of the chapter, else any number of minutes. Kept:
  // the next listening, in this book or another, starts with the same.
  const handleSetSleepTimer = (choice: number) => {
    void saveViewChoices(
      envConfig,
      bookKey,
      choice > 0 ? { ttsSleepTimer: choice, ttsSleepMinutes: choice } : { ttsSleepTimer: choice },
      false,
      false,
    );
    getSleepTimer().set(Math.max(0, choice), playbackStateRef.current === 'playing');
    followChapterEnd();
  };

  const handleAddSleepTime = (minutes: number) => getSleepTimer().add(minutes);

  const handleToggleTTSBar = () => {
    const shown = getViewSettings(bookKey)?.showTTSBar ?? true;
    void saveViewSettings(envConfig, bookKey, 'showTTSBar', !shown, false, false);
  };

  // The page on screen, as a place to read from: the view's own last position,
  // set at each page turn, before the store's.
  const pagePlace = () => {
    const view = getView(bookKey);
    const range = view?.lastLocation?.range ?? getProgress(bookKey)?.range;
    if (!view || !range) return null;
    const doc = range.startContainer.ownerDocument;
    const index = view.renderer.getContents().find((content) => content.doc === doc)?.index;
    return { index: index ?? view.renderer.primaryIndex, range };
  };

  // « Lire cette page »: the voice comes to the page on screen.
  const handleReadThisPage = async () => {
    const place = pagePlace();
    const controller = ttsControllerRef.current;
    if (!place || !controller) return;
    sectionChangingTimestampRef.current = Date.now();
    followingTTSLocationRef.current = true;
    setShowBackToCurrentTTSLocation(false);
    // A scanned page has no first visible word: it is read from its top.
    const { isFixedLayout } = getBookData(bookKey) ?? {};
    await controller.readFrom(isFixedLayout ? { index: place.index, range: null } : place);
  };

  // From the player: the page goes there, then the voice.
  const moveVoice = async (move: (view: FoliateView) => unknown) => {
    const view = getView(bookKey);
    if (!view || !ttsControllerRef.current) return;
    sectionChangingTimestampRef.current = Date.now();
    const before = view.lastLocation;
    await move(view);
    // A scrolled page tells where it is a moment after it stops.
    for (let i = 0; i < 12 && view.lastLocation === before; i++) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    await handleReadThisPage();
  };

  const handleSeekInChapter = (position: number) =>
    moveVoice((view) => {
      const at = Math.min(0.995, Math.max(0, position));
      if (line?.wholeBook) return view.goToFraction(at);
      const index = getProgress(bookKey)?.index ?? view.renderer.primaryIndex;
      return view.renderer.goTo({ index, anchor: at });
    });

  const handleSkipChapter = async (dir: 1 | -1) => {
    const view = getView(bookKey);
    const place = pagePlace();
    if (!view || !place) return;
    const target = chapterTarget(view, place, dir, line?.position ?? 0);
    if (target === null) return;
    await moveVoice(() => view.goTo(target));
  };

  const refreshTtsLang = useCallback(() => {
    const speakingLang = ttsControllerRef.current?.getSpeakingLang();
    if (speakingLang) {
      setTtsLang(speakingLang);
    }
  }, []);

  // Media session action handler effect
  useEffect(() => {
    const { current: mediaSession } = mediaSessionRef;
    if (mediaSession) {
      mediaSession.setActionHandler('play', () => {
        handleTogglePlay();
      });

      mediaSession.setActionHandler('pause', () => {
        handleTogglePlay();
      });

      mediaSession.setActionHandler('stop', () => {
        handlePause();
      });

      mediaSession.setActionHandler('seekforward', () => {
        handleForward(true);
      });

      mediaSession.setActionHandler('seekbackward', () => {
        handleBackward(true);
      });

      mediaSession.setActionHandler('nexttrack', () => {
        handleForward();
      });

      mediaSession.setActionHandler('previoustrack', () => {
        handleBackward();
      });
    }
  }, [handleTogglePlay, handlePause, handleForward, handleBackward, mediaSessionRef]);

  return {
    isPlaying,
    isPaused,
    ttsLang,
    ttsClientsInited,
    isTTSActive: ttsController !== null,
    showIndicator,
    showTTSBar: viewSettings?.showTTSBar ?? true,
    showBackToCurrentTTSLocation,
    rate: viewSettings?.ttsRate ?? 1,
    sleepChoice: viewSettings?.ttsSleepTimer ?? SLEEP_OFF,
    sleepMinutes: viewSettings?.ttsSleepMinutes ?? 30,
    sleepState,
    chapterLine: line,
    chapterLabel: progress?.sectionLabel ?? '',
    chapterRemainingSec: ttsTime.chapterRemainingSec,
    bookRemainingSec: ttsTime.bookRemainingSec,
    finishAtTimestamp: ttsTime.finishAtTimestamp,
    handleTogglePlay,
    handleBackward,
    handleForward,
    handlePause,
    handleSetRate,
    handleSetLangVolume,
    handleSetVoice,
    handleGetVoices,
    handleGetVoiceIdForLang,
    handleSetSleepTimer,
    handleAddSleepTime,
    handleToggleTTSBar,
    handleReadThisPage,
    handleSeekInChapter,
    handleSkipChapter,
    handleBackToCurrentTTSLocation,
    refreshTtsLang,
  };
};
