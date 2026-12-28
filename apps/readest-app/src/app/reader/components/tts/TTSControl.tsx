import clsx from 'clsx';
import React, { useState, useRef, useEffect } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useThemeStore } from '@/store/themeStore';
import { useReaderStore } from '@/store/readerStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useTTSControl } from '@/app/reader/hooks/useTTSControl';
import { IconExpand, IconStop } from '@/components/icons/lisetlead';
import { eventDispatcher } from '@/utils/event';
import { Insets } from '@/types/misc';
import Dialog from '@/components/Dialog';
import TTSPanel from './TTSPanel';
import TTSIcon from './TTSIcon';
import TTSBar, { PlayerTab } from './TTSBar';
import { barBottom } from '../barPlace';
import { RoundButton } from '../parts';

interface TTSControlProps {
  bookKey: string;
  gridInsets: Insets;
  /** The phone's dock is drawn, whatever the width (tablets held upright). */
  forceMobileLayout?: boolean;
  /** One of the dock's panels (theme, progress, text) is open over the page. */
  panelOpen?: boolean;
}

// What the player needs on a phone: the chapter, the transport and the open tab,
// without scrolling; the page still shows above it. With room for a title on two
// lines, and what the phone keeps at the bottom counted apart.
const PLAYER_HEIGHT = 644;

const TTSControl: React.FC<TTSControlProps> = ({
  bookKey,
  gridInsets,
  forceMobileLayout = false,
  panelOpen = false,
}) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { safeAreaInsets } = useThemeStore();
  const { hoveredBookKey, setHoveredBookKey, getViewSettings } = useReaderStore();
  const { getBookData } = useBookDataStore();

  const viewSettings = getViewSettings(bookKey);
  const bookTitle = getBookData(bookKey)?.book?.title ?? '';

  const [showPanel, setShowPanel] = useState(false);
  const [tab, setTab] = useState<PlayerTab>('speed');

  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backButtonTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showIndicatorWithinTimeout, setShowIndicatorWithinTimeout] = useState(true);

  const [shouldMountBackButton, setShouldMountBackButton] = useState(false);
  const [isBackButtonVisible, setIsBackButtonVisible] = useState(false);

  const tts = useTTSControl({
    bookKey,
    onRequestHidePanel: () => setShowPanel(false),
  });

  useEffect(() => {
    if (tts.showBackToCurrentTTSLocation) {
      setShouldMountBackButton(true);
      const fadeInTimeout = setTimeout(() => {
        setIsBackButtonVisible(true);
      }, 10);
      return () => clearTimeout(fadeInTimeout);
    } else {
      setIsBackButtonVisible(false);
      if (backButtonTimeoutRef.current) {
        clearTimeout(backButtonTimeoutRef.current);
      }
      backButtonTimeoutRef.current = setTimeout(() => {
        setShouldMountBackButton(false);
      }, 300);
      return;
    }
  }, [tts.showBackToCurrentTTSLocation]);

  useEffect(() => {
    if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    hoverTimeoutRef.current = hoveredBookKey
      ? setTimeout(() => setShowIndicatorWithinTimeout(true), 100)
      : setTimeout(() => setShowIndicatorWithinTimeout(false), 5000);
    return () => {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
    };
  }, [hoveredBookKey]);

  const stop = () => eventDispatcher.dispatch('tts-stop', { bookKey });

  const openPanel = (next?: PlayerTab) => {
    if (tts.isTTSActive) tts.refreshTtsLang();
    if (next) setTab(next);
    setShowPanel(true);
  };
  const openPanelRef = useRef(openPanel);
  openPanelRef.current = openPanel;

  // « Écouter », pressed while the voice reads, opens the player (it used to
  // stop the voice: nothing said how to change its speed or its voice).
  useEffect(() => {
    const onOpen = (event: CustomEvent) => {
      if (event.detail?.bookKey === bookKey) openPanelRef.current();
    };
    eventDispatcher.on('tts-open-panel', onOpen);
    return () => eventDispatcher.off('tts-open-panel', onOpen);
  }, [bookKey]);

  const onPhone = forceMobileLayout || window.innerWidth < 640;
  const barsUp = hoveredBookKey === bookKey;
  const bottom = barBottom(gridInsets.bottom, appService?.isAndroidApp, onPhone && barsUp);
  // A wide screen's own bar takes the player's place while the mouse is on it.
  const barVisible = onPhone ? !panelOpen : !barsUp;

  return (
    <>
      {shouldMountBackButton && (
        <div
          className={clsx(
            'pointer-events-none absolute inset-x-0 z-40 flex justify-center px-3',
            'transition-[opacity,top] duration-300',
            isBackButtonVisible ? 'opacity-100' : 'opacity-0',
          )}
          // In the page's top margin, or under the reader's bar when it is shown.
          style={{ top: `${(safeAreaInsets?.top || 0) + (barsUp ? 64 : 2)}px` }}
        >
          <div className='lel-player eink-bordered pointer-events-auto flex items-center gap-1 rounded-full p-1 text-sm font-medium'>
            <button
              type='button'
              onClick={tts.handleBackToCurrentTTSLocation}
              className='h-9 whitespace-nowrap rounded-full px-3'
            >
              {_('Back to the voice')}
            </button>
            <button
              type='button'
              onClick={tts.handleReadThisPage}
              className='eink:bg-base-content eink:text-base-100 h-9 whitespace-nowrap rounded-full bg-[#e8c06a] px-3 text-[#101728]'
            >
              {_('Read this page')}
            </button>
          </div>
        </div>
      )}
      {tts.showIndicator && !tts.showTTSBar && !panelOpen && showIndicatorWithinTimeout && (
        <div
          className={clsx(
            'absolute z-40 h-12 w-12 transition-[bottom] duration-300',
            viewSettings?.rtl ? 'left-5' : 'right-5',
          )}
          style={{ bottom: `${bottom + (onPhone ? 0 : 52)}px` }}
        >
          <TTSIcon
            isPlaying={tts.isPlaying}
            ttsInited={tts.ttsClientsInited}
            onClick={() => (showPanel ? setShowPanel(false) : openPanel())}
          />
        </div>
      )}
      {tts.showIndicator && tts.showTTSBar && (
        <TTSBar
          bookKey={bookKey}
          loading={!tts.ttsClientsInited}
          isPlaying={tts.isPlaying}
          rate={tts.rate}
          sleepChoice={tts.sleepChoice}
          sleepState={tts.sleepState}
          line={tts.chapterLine}
          visible={barVisible}
          bottom={bottom}
          onTogglePlay={tts.handleTogglePlay}
          onStop={stop}
          onBackward={tts.handleBackward}
          onForward={tts.handleForward}
          onOpen={openPanel}
          onMouseEnter={() => !onPhone && setHoveredBookKey('')}
        />
      )}
      {/* A sheet from the bottom on a phone, the page still showing above it. */}
      <Dialog
        id='tts-player'
        isOpen={showPanel && tts.ttsClientsInited}
        onClose={() => setShowPanel(false)}
        snapHeight={Math.min(
          0.94,
          (PLAYER_HEIGHT + (safeAreaInsets?.bottom ?? 0)) / window.innerHeight,
        )}
        title={_('Read Aloud')}
        header={
          <div className='flex h-11 w-full items-center gap-1 ps-1 pe-2'>
            <RoundButton label={_('Close')} onClick={() => setShowPanel(false)}>
              <IconExpand size={24} />
            </RoundButton>
            <h2 className='min-w-0 flex-1 truncate text-sm font-medium opacity-75'>{bookTitle}</h2>
            <button
              type='button'
              onClick={stop}
              className='bg-base-content/[0.07] eink:border eink:border-base-content flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium active:scale-95'
            >
              <IconStop size={14} />
              {_('Stop')}
            </button>
          </div>
        }
        bgClassName='sm:!bg-black/20 !bg-black/20'
        boxClassName='sm:!w-[480px] sm:!max-w-[480px] sm:!h-auto sm:max-h-[90vh]'
        contentClassName='!px-4 sm:!px-6'
      >
        {showPanel && tts.ttsClientsInited && (
          <div style={{ paddingBottom: `${(safeAreaInsets?.bottom || 0) + 16}px` }}>
            <TTSPanel
              bookKey={bookKey}
              ttsLang={tts.ttsLang}
              isPlaying={tts.isPlaying}
              tab={tab}
              onTab={setTab}
              chapterTitle={tts.chapterLabel || bookTitle}
              line={tts.chapterLine}
              bookRemainingSec={tts.bookRemainingSec}
              sleepChoice={tts.sleepChoice}
              sleepMinutes={tts.sleepMinutes}
              sleepState={tts.sleepState}
              onTogglePlay={tts.handleTogglePlay}
              onBackward={tts.handleBackward}
              onForward={tts.handleForward}
              onSeekInChapter={tts.handleSeekInChapter}
              onSkipChapter={tts.handleSkipChapter}
              onSetRate={tts.handleSetRate}
              onSetSleepTimer={tts.handleSetSleepTimer}
              onAddSleepTime={tts.handleAddSleepTime}
              onSetLangVolume={tts.handleSetLangVolume}
              onGetVoices={tts.handleGetVoices}
              onSetVoice={tts.handleSetVoice}
              onGetVoiceIdForLang={tts.handleGetVoiceIdForLang}
              onToggleTTSBar={tts.handleToggleTTSBar}
            />
          </div>
        )}
      </Dialog>
    </>
  );
};

export default TTSControl;
