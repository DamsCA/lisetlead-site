import clsx from 'clsx';
import React, { useRef } from 'react';
import {
  IconPause,
  IconPlay,
  IconSkipBack,
  IconSkipForward,
  IconStop,
  IconTimer,
  IconTimerOn,
} from '@/components/icons/lisetlead';
import { useTranslation } from '@/hooks/useTranslation';
import { ChapterLine } from '@/utils/ttsChapter';
import { SLEEP_CHAPTER_END, SleepState } from '@/utils/sleepTimer';
import { formatDuration, formatRate } from '@/utils/ttsPlayer';
import { getLocale } from '@/utils/misc';
import { BAR_HEIGHT } from '../barPlace';
import { PLAY_CLASS, RoundButton } from '../parts';
import { useBankedMinutes } from './useBankedMinutes';
import { useSleepLeft } from './useSleepLeft';

export type PlayerTab = 'speed' | 'timer' | 'voice';

interface TTSBarProps {
  bookKey: string;
  /** The voice is on its way: nothing to command yet, but it can be stopped. */
  loading: boolean;
  isPlaying: boolean;
  rate: number;
  sleepChoice: number;
  sleepState: SleepState;
  line: ChapterLine | null;
  visible: boolean;
  /** From the bottom of the page, in px. */
  bottom: number;
  onTogglePlay: () => void;
  onStop: () => void;
  onBackward: (byMark: boolean) => void;
  onForward: (byMark: boolean) => void;
  onOpen: (tab?: PlayerTab) => void;
  onMouseEnter?: () => void;
}

/** One end of the capsule: a value or a sign, and what it is under it. */
const End: React.FC<{
  label: string;
  text: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, text, active, disabled, onClick, children }) => (
  <button
    type='button'
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
    className={clsx(
      'flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl',
      'transition-transform active:scale-95 disabled:opacity-40',
      active && 'lel-accent-text',
    )}
  >
    <span className='flex h-6 items-center text-[17px] font-semibold tabular-nums leading-none'>
      {children}
    </span>
    <span className='whitespace-nowrap text-[11px] font-medium leading-4 opacity-75'>{text}</span>
  </button>
);

/**
 * The player over the page, while the voice reads: speed, sentence before, play,
 * sentence after, sleep timer. Both ends open the whole player (TTSPanel), and
 * so does a finger sliding up. Its thin line is the chapter; the paler part is
 * already downloaded.
 */
const TTSBar: React.FC<TTSBarProps> = ({
  bookKey,
  loading,
  isPlaying,
  rate,
  sleepChoice,
  sleepState,
  line,
  visible,
  bottom,
  onTogglePlay,
  onStop,
  onBackward,
  onForward,
  onOpen,
  onMouseEnter,
}) => {
  const _ = useTranslation();
  const touchY = useRef<number | null>(null);
  const banked = useBankedMinutes(bookKey);
  const left = useSleepLeft(sleepState);

  const position = line?.position ?? 0;
  const ahead = line?.minutes ? (banked * rate) / line.minutes : 0;
  const percent = (value: number) => `${Math.min(100, Math.max(0, value * 100))}%`;

  const timerOn = sleepChoice === SLEEP_CHAPTER_END || left > 0;
  const timerText =
    sleepChoice === SLEEP_CHAPTER_END
      ? _('Chapter')
      : left > 0
        ? formatDuration(Math.max(60, Math.ceil(left / 60_000) * 60))
        : _('Sleep timer');

  return (
    <div
      data-testid='tts-bar'
      aria-hidden={!visible}
      className={clsx(
        'absolute inset-x-0 z-40 mx-auto flex justify-center px-3 sm:w-[400px]',
        'transition-[opacity,bottom] duration-300',
        visible ? 'opacity-100' : 'pointer-events-none opacity-0',
      )}
      style={{ bottom: `${bottom}px` }}
      onMouseEnter={onMouseEnter}
      onTouchStart={(e) => {
        touchY.current = e.touches[0]?.clientY ?? null;
      }}
      onTouchEnd={(e) => {
        const end = e.changedTouches[0]?.clientY;
        if (touchY.current !== null && end !== undefined && touchY.current - end > 28) onOpen();
        touchY.current = null;
      }}
    >
      <div
        role='group'
        aria-label={_('Read Aloud')}
        className={clsx(
          'lel-player text-base-content relative grid w-full grid-cols-5 items-center px-2',
          'eink:border-base-content eink:bg-base-100 eink:border rounded-[1.875rem]',
        )}
        style={{ height: `${BAR_HEIGHT}px` }}
      >
        <div
          aria-hidden='true'
          className='bg-base-content/10 pointer-events-none absolute inset-x-[1.875rem] top-0 h-[3px] overflow-hidden rounded-full'
        >
          <div
            className='absolute inset-y-0 left-0 bg-[#e8c06a]/40'
            style={{ width: percent(position + ahead) }}
          />
          <div
            className='eink:bg-base-content absolute inset-y-0 left-0 bg-[#e8c06a]'
            style={{ width: percent(position) }}
          />
        </div>

        <End
          label={`${_('Speed')} ${formatRate(rate, getLocale())}`}
          text={_('Speed')}
          disabled={loading}
          onClick={() => onOpen('speed')}
        >
          {formatRate(rate, getLocale())}
        </End>
        <RoundButton
          label={_('Previous Sentence')}
          disabled={loading}
          onClick={() => onBackward(true)}
          className='hover:bg-base-content/[0.06] h-11 w-11 justify-self-center'
        >
          <IconSkipBack size={28} />
        </RoundButton>
        <RoundButton
          label={loading ? _('Stop') : isPlaying ? _('Pause') : _('Play')}
          onClick={loading ? onStop : onTogglePlay}
          className={clsx('relative h-12 w-12 justify-self-center', PLAY_CLASS)}
        >
          {loading ? (
            <>
              <span
                aria-hidden='true'
                className='absolute inset-1 animate-spin rounded-full border-2 border-[#101728]/20 border-t-[#101728]'
              />
              <IconStop size={14} />
            </>
          ) : isPlaying ? (
            <IconPause size={26} />
          ) : (
            <IconPlay size={26} />
          )}
        </RoundButton>
        <RoundButton
          label={_('Next Sentence')}
          disabled={loading}
          onClick={() => onForward(true)}
          className='hover:bg-base-content/[0.06] h-11 w-11 justify-self-center'
        >
          <IconSkipForward size={28} />
        </RoundButton>
        <End
          label={`${_('Sleep timer')}${timerOn ? ` ${timerText}` : ''}`}
          text={timerText}
          active={timerOn}
          disabled={loading}
          onClick={() => onOpen('timer')}
        >
          {timerOn ? <IconTimerOn size={22} /> : <IconTimer size={22} />}
        </End>
      </div>
    </div>
  );
};

export default TTSBar;
