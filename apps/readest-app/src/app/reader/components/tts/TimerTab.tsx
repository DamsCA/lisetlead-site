import React, { useEffect, useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import {
  SLEEP_CHAPTER_END,
  SLEEP_OFF,
  SLEEP_PRESETS,
  SleepState,
  formatCountdown,
} from '@/utils/sleepTimer';
import { formatDuration } from '@/utils/ttsPlayer';
import { Card, Choice } from '../parts';
import MinutesWheel from './MinutesWheel';
import { useSettled } from './useSettled';
import { useSleepLeft } from './useSleepLeft';

interface TimerTabProps {
  /** 0 for none, -1 for the end of the chapter, else a number of minutes. */
  choice: number;
  /** The last number of minutes chosen: the wheel waits there. */
  minutes: number;
  state: SleepState;
  haptics?: boolean;
  onSet: (choice: number) => void;
  onAdd: (minutes: number) => void;
}

const TimerTab: React.FC<TimerTabProps> = ({ choice, minutes, state, haptics, onSet, onAdd }) => {
  const _ = useTranslation();
  const left = useSleepLeft(state);
  // What the finger is on; the timer starts from the notch it stops on.
  const [rolled, setRolled] = useState<number | null>(null);
  const settle = useSettled((value: number) => {
    onSet(value);
  });
  useEffect(() => setRolled(null), [choice, state]);

  const shown = rolled ?? choice;
  const pick = (value: number) => {
    setRolled(value);
    onSet(value);
  };

  const status =
    shown === SLEEP_CHAPTER_END
      ? _('Stops at the end of the chapter')
      : shown === SLEEP_OFF
        ? _('The voice reads without stopping')
        : rolled === null && left > 0
          ? _('Stops in {{time}}', { time: formatCountdown(left) })
          : _('Stops in {{time}}', { time: formatDuration(shown * 60) });

  return (
    <Card>
      <div className='mb-2 flex h-9 items-center justify-between gap-3'>
        <span className='text-[0.95rem] font-medium tabular-nums'>{status}</span>
        {shown > 0 && left > 0 && (
          <button
            type='button'
            onClick={() => onAdd(5)}
            className='bg-base-content/[0.07] h-9 shrink-0 rounded-full px-4 text-sm font-medium active:scale-95'
          >
            + 5 min
          </button>
        )}
      </div>
      <MinutesWheel
        value={shown > 0 ? shown : minutes}
        label={_('Sleep timer')}
        idle={shown <= 0}
        haptics={haptics}
        onChange={(value) => {
          setRolled(value);
          settle(value);
        }}
      />
      <div className='mt-4 grid grid-cols-4 gap-2'>
        {SLEEP_PRESETS.map((preset) => (
          <Choice key={preset} selected={preset === shown} onClick={() => pick(preset)}>
            {formatDuration(preset * 60)}
          </Choice>
        ))}
      </div>
      <div className='mt-2 grid grid-cols-2 gap-2'>
        <Choice selected={shown === SLEEP_CHAPTER_END} onClick={() => pick(SLEEP_CHAPTER_END)}>
          {_('End of the chapter')}
        </Choice>
        <Choice selected={shown === SLEEP_OFF} onClick={() => pick(SLEEP_OFF)}>
          {_('No timer')}
        </Choice>
      </div>
      <p className='mt-3 text-center text-xs leading-snug opacity-65'>
        {_('Your choice is kept for the next times.')}
      </p>
    </Card>
  );
};

export default TimerTab;
