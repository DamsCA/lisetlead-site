import React, { useEffect, useRef, useState } from 'react';
import { IconNext, IconPrevious } from '@/components/icons/lisetlead';
import { useTranslation } from '@/hooks/useTranslation';
import { ChapterLine } from '@/utils/ttsChapter';
import { formatDuration } from '@/utils/ttsPlayer';
import { RoundButton } from '../parts';

const STEPS = 1000;

interface ChapterTimelineProps {
  title: string;
  line: ChapterLine | null;
  rate: number;
  /** Minutes of voice already downloaded ahead. */
  banked: number;
  bookRemainingSec: number | null;
  onSeek: (position: number) => void;
  onSkipChapter: (dir: 1 | -1) => void;
}

/** The chapter being read: its name, the one before, the one after, and a line
 * to go anywhere in it. */
const ChapterTimeline: React.FC<ChapterTimelineProps> = ({
  title,
  line,
  rate,
  banked,
  bookRemainingSec,
  onSeek,
  onSkipChapter,
}) => {
  const _ = useTranslation();
  const ref = useRef<HTMLInputElement>(null);
  const seek = useRef(onSeek);
  seek.current = onSeek;
  // Where the finger holds the thumb; kept until the page has got there.
  const [held, setHeld] = useState<number | null>(null);
  const position = held ?? line?.position ?? 0;

  useEffect(() => setHeld(null), [line?.position]);

  // The browser's own "change" comes once, when the thumb is let go (React's
  // comes at every pixel).
  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    const onRelease = () => seek.current(Number(input.value) / STEPS);
    input.addEventListener('change', onRelease);
    return () => input.removeEventListener('change', onRelease);
  }, [line === null]); // eslint-disable-line react-hooks/exhaustive-deps

  const seconds = line?.minutes ? (line.minutes * 60) / rate : null;
  const percent = `${Math.round(position * 100)} %`;
  const spoken = seconds ? formatDuration(position * seconds) : percent;
  const ahead = line?.minutes ? (banked * rate) / line.minutes : 0;
  const stop = (value: number) => String(Math.min(1, Math.max(0, value)));

  return (
    <section className='flex flex-col gap-1'>
      <div className='flex items-center gap-2'>
        <RoundButton label={_('Previous Chapter')} onClick={() => onSkipChapter(-1)}>
          <IconPrevious size={24} />
        </RoundButton>
        <h3 className='font-display line-clamp-2 min-w-0 flex-1 break-words text-center text-[1.05rem] font-semibold leading-snug'>
          {title}
        </h3>
        <RoundButton label={_('Next Chapter')} onClick={() => onSkipChapter(1)}>
          <IconNext size={24} />
        </RoundButton>
      </div>
      {line && (
        <div className='px-1'>
          <input
            ref={ref}
            type='range'
            min={0}
            max={STEPS}
            step={1}
            value={Math.round(position * STEPS)}
            aria-label={line.wholeBook ? _('Place in the book') : _('Place in the chapter')}
            aria-valuetext={spoken}
            onChange={(e) => setHeld(Number(e.target.value) / STEPS)}
            className='lel-timeline block w-full'
            style={
              {
                '--lu': stop(position),
                '--pret': stop(position + ahead),
              } as React.CSSProperties
            }
          />
          <div className='flex items-baseline justify-between gap-2 text-xs tabular-nums opacity-70'>
            <span>{spoken}</span>
            {bookRemainingSec !== null && !line.wholeBook && (
              <span>{_('Book ends in {{time}}', { time: formatDuration(bookRemainingSec) })}</span>
            )}
            <span>
              {seconds
                ? `− ${formatDuration((1 - position) * seconds)}`
                : bookRemainingSec !== null
                  ? `− ${formatDuration(bookRemainingSec)}`
                  : ''}
            </span>
          </div>
        </div>
      )}
    </section>
  );
};

export default ChapterTimeline;
