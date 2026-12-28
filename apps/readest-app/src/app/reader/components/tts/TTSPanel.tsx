import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import {
  IconFastForward,
  IconPause,
  IconPlay,
  IconRewind,
  IconSkipBack,
  IconSkipForward,
} from '@/components/icons/lisetlead';
import { TTSVoicesGroup } from '@/services/tts';
import type { TTSHighlightGranularity } from '@/services/tts/types';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useTranslation } from '@/hooks/useTranslation';
import SegmentedControl from '@/components/SegmentedControl';
import { saveViewSettings } from '@/helpers/settings';
import { eventDispatcher } from '@/utils/event';
import { getLocale } from '@/utils/misc';
import { prenomVoix } from '@/utils/offrePlus';
import { SLEEP_CHAPTER_END, SleepState } from '@/utils/sleepTimer';
import { ChapterLine } from '@/utils/ttsChapter';
import { baseLang, mergeVoiceGroups } from '@/utils/voiceMenu';
import { clampRate, formatDuration, formatRate } from '@/utils/ttsPlayer';
import { PLAY_CLASS, Card, RoundButton } from '../parts';
import type { PlayerTab } from './TTSBar';
import ChapterTimeline from './ChapterTimeline';
import SpeedTab from './SpeedTab';
import TimerTab from './TimerTab';
import VoicesTab from './VoicesTab';
import { useBankedMinutes } from './useBankedMinutes';
import { useSettled } from './useSettled';
import { useSleepLeft } from './useSleepLeft';

interface TTSPanelProps {
  bookKey: string;
  ttsLang: string;
  isPlaying: boolean;
  tab: PlayerTab;
  onTab: (tab: PlayerTab) => void;
  chapterTitle: string;
  line: ChapterLine | null;
  bookRemainingSec: number | null;
  sleepChoice: number;
  sleepMinutes: number;
  sleepState: SleepState;
  onTogglePlay: () => void;
  onBackward: (byMark: boolean) => void;
  onForward: (byMark: boolean) => void;
  onSeekInChapter: (position: number) => void;
  onSkipChapter: (dir: 1 | -1) => void;
  onSetRate: (rate: number) => void;
  onSetSleepTimer: (choice: number) => void;
  onAddSleepTime: (minutes: number) => void;
  onSetLangVolume: (lang: string, volume: number) => void;
  onGetVoices: (lang: string) => Promise<TTSVoicesGroup[]>;
  onSetVoice: (voice: string, lang: string) => void;
  onGetVoiceIdForLang: (lang: string) => Promise<string>;
  onToggleTTSBar: () => void;
}

/** One of the three things the reader sets, with what it is set to now. */
const Tile: React.FC<{
  id: PlayerTab;
  label: string;
  value: string;
  selected: boolean;
  onSelect: (tab: PlayerTab) => void;
}> = ({ id, label, value, selected, onSelect }) => (
  <button
    type='button'
    role='tab'
    id={`tts-tab-${id}`}
    aria-selected={selected}
    aria-controls='tts-tab-panel'
    onClick={() => onSelect(id)}
    className={clsx(
      'flex h-[3.75rem] min-w-0 flex-col items-center justify-center rounded-2xl px-2 transition-colors',
      selected
        ? 'eink:border-2 eink:border-base-content bg-[#e8c06a]/25 ring-[1.5px] ring-inset ring-[#e8c06a]'
        : 'bg-base-content/[0.045] eink:border eink:border-base-content',
    )}
  >
    <span className='text-xs leading-4 opacity-70'>{label}</span>
    <span className='max-w-full truncate text-[0.95rem] font-semibold tabular-nums leading-6'>
      {value}
    </span>
  </button>
);

/**
 * The read-aloud player, opened from the bar over the page or from « Écouter »:
 * the chapter and where the voice is in it, the transport, then speed, sleep
 * timer and voices, each kept for the next times. (Third shape: Readest's small
 * popup until 15 Oct 2026, one long list of cards until 28 Dec 2026.)
 */
const TTSPanel: React.FC<TTSPanelProps> = ({
  bookKey,
  ttsLang,
  isPlaying,
  tab,
  onTab,
  chapterTitle,
  line,
  bookRemainingSec,
  sleepChoice,
  sleepMinutes,
  sleepState,
  onTogglePlay,
  onBackward,
  onForward,
  onSeekInChapter,
  onSkipChapter,
  onSetRate,
  onSetSleepTimer,
  onAddSleepTime,
  onSetLangVolume,
  onGetVoices,
  onSetVoice,
  onGetVoiceIdForLang,
  onToggleTTSBar,
}) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { getViewSettings, setViewSettings } = useReaderStore();
  const { getBookData } = useBookDataStore();
  const viewSettings = getViewSettings(bookKey);
  const locale = getLocale();
  const banked = useBankedMinutes(bookKey);
  const left = useSleepLeft(sleepState);

  // The languages read aloud, the book's first, then the translation's. A PDF
  // read as its pages has only the one found in its text (services/tts/pdfPages).
  const [langs] = useState(() => {
    const { book, isFixedLayout } = getBookData(bookKey) ?? {};
    const list = [book?.format === 'PDF' && isFixedLayout ? '' : book?.primaryLanguage, ttsLang];
    if (viewSettings?.translationEnabled) {
      list.splice(1, 0, viewSettings.translateTargetLang || getLocale());
    }
    return [...new Set(list.filter((l): l is string => !!l).map(baseLang))].filter(Boolean);
  });

  const [rate, setRate] = useState(clampRate(viewSettings?.ttsRate ?? 1));
  const [voiceGroups, setVoiceGroups] = useState<TTSVoicesGroup[]>([]);
  const [selectedByLang, setSelectedByLang] = useState<Record<string, string>>({});

  const refreshSelection = async () => {
    const chosen = await Promise.all(
      langs.map(async (lang) => [lang, await onGetVoiceIdForLang(lang)] as const),
    );
    setSelectedByLang(Object.fromEntries(chosen));
  };

  useEffect(() => {
    void (async () => {
      const lists = await Promise.all(langs.map(onGetVoices));
      setVoiceGroups(mergeVoiceGroups(lists.flat()));
      await refreshSelection();
    })();
    const onVoiceChanged = (event: CustomEvent) => {
      const detail = event.detail as { bookKey?: string };
      if (detail?.bookKey && detail.bookKey !== bookKey) return;
      void refreshSelection();
    };
    eventDispatcher.on('tts-voice-changed', onVoiceChanged);
    return () => eventDispatcher.off('tts-voice-changed', onVoiceChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey]);

  const keepRate = useSettled((value: number) => {
    void saveViewSettings(envConfig, bookKey, 'ttsRate', value, false, false);
  });
  const applyRate = (next: number) => {
    const value = clampRate(next);
    setRate(value);
    onSetRate(value);
    keepRate(value);
  };

  const selectVoice = (lang: string, voiceId: string, voiceLang: string) => {
    onSetVoice(voiceId, voiceLang);
    setSelectedByLang((prev) => ({ ...prev, [lang]: voiceId }));
    const vs = getViewSettings(bookKey);
    if (vs) setViewSettings(bookKey, { ...vs, ttsVoice: voiceId });
  };

  const spokenLang = langs.includes(baseLang(ttsLang)) ? baseLang(ttsLang) : (langs[0] ?? '');
  const voiceName = prenomVoix(
    voiceGroups.flatMap((g) => g.voices).find((v) => v.id === selectedByLang[spokenLang])?.name,
  );
  const timerValue =
    sleepChoice === SLEEP_CHAPTER_END
      ? _('Chapter')
      : left > 0
        ? formatDuration(Math.max(60, Math.ceil(left / 60_000) * 60))
        : _('No sleep timer set');

  return (
    <div className='flex flex-col gap-4'>
      <ChapterTimeline
        title={chapterTitle}
        line={line}
        rate={rate}
        banked={banked}
        bookRemainingSec={bookRemainingSec}
        onSeek={onSeekInChapter}
        onSkipChapter={onSkipChapter}
      />

      <section className='grid grid-cols-5 items-center justify-items-center gap-y-0.5'>
        <RoundButton label={_('Previous Paragraph')} onClick={() => onBackward(false)}>
          <IconRewind size={26} />
        </RoundButton>
        <RoundButton label={_('Previous Sentence')} onClick={() => onBackward(true)}>
          <IconSkipBack size={28} />
        </RoundButton>
        <RoundButton
          label={isPlaying ? _('Pause') : _('Play')}
          onClick={onTogglePlay}
          className={clsx('row-span-2 h-16 w-16', PLAY_CLASS)}
        >
          {isPlaying ? <IconPause size={34} /> : <IconPlay size={34} />}
        </RoundButton>
        <RoundButton label={_('Next Sentence')} onClick={() => onForward(true)}>
          <IconSkipForward size={28} />
        </RoundButton>
        <RoundButton label={_('Next Paragraph')} onClick={() => onForward(false)}>
          <IconFastForward size={26} />
        </RoundButton>
        {[_('Paragraph'), _('Sentence'), _('Sentence'), _('Paragraph')].map((caption, i) => (
          <span key={i} aria-hidden='true' className='text-[11px] leading-4 opacity-65'>
            {caption}
          </span>
        ))}
      </section>

      <div className='flex flex-col gap-2'>
        <div role='tablist' aria-label={_('Read Aloud')} className='grid grid-cols-3 gap-2'>
          <Tile
            id='speed'
            label={_('Speed')}
            value={formatRate(rate, locale)}
            selected={tab === 'speed'}
            onSelect={onTab}
          />
          <Tile
            id='timer'
            label={_('Sleep timer')}
            value={timerValue}
            selected={tab === 'timer'}
            onSelect={onTab}
          />
          <Tile
            id='voice'
            label={_('Voice')}
            value={voiceName ?? '…'}
            selected={tab === 'voice'}
            onSelect={onTab}
          />
        </div>
        <div role='tabpanel' id='tts-tab-panel' aria-labelledby={`tts-tab-${tab}`}>
          {tab === 'speed' && (
            <SpeedTab rate={rate} haptics={appService?.hasHaptics} onChange={applyRate} />
          )}
          {tab === 'timer' && (
            <TimerTab
              choice={sleepChoice}
              minutes={sleepMinutes}
              state={sleepState}
              haptics={appService?.hasHaptics}
              onSet={onSetSleepTimer}
              onAdd={onAddSleepTime}
            />
          )}
          {tab === 'voice' && (
            <VoicesTab
              langs={langs}
              voiceGroups={voiceGroups}
              selectedByLang={selectedByLang}
              onSelect={selectVoice}
              onSetVolume={onSetLangVolume}
            />
          )}
        </div>
      </div>

      <Card className='flex flex-col gap-1 !py-2'>
        <div className='flex min-h-11 items-center justify-between gap-3'>
          <span>{_('Highlighting')}</span>
          <SegmentedControl<TTSHighlightGranularity>
            ariaLabel={_('Highlighting')}
            options={[
              { value: 'sentence', label: _('Sentence') },
              { value: 'word', label: _('Word') },
            ]}
            value={viewSettings?.ttsHighlightGranularity ?? 'sentence'}
            onChange={(next) =>
              void saveViewSettings(envConfig, bookKey, 'ttsHighlightGranularity', next)
            }
          />
        </div>
        <label className='flex min-h-11 cursor-pointer items-center justify-between gap-3'>
          <span>{_('Player over the page')}</span>
          <input
            type='checkbox'
            className='toggle toggle-sm'
            checked={viewSettings?.showTTSBar ?? true}
            onChange={onToggleTTSBar}
          />
        </label>
        {banked >= 1 && (
          <div className='flex min-h-11 items-center justify-between gap-3'>
            <span>{_('Ready without a network')}</span>
            <span className='text-sm tabular-nums opacity-70'>{formatDuration(banked * 60)}</span>
          </div>
        )}
      </Card>
    </div>
  );
};

export default TTSPanel;
