import React from 'react';
import { formatDuration } from '@/utils/ttsPlayer';
import { MAX_SLEEP_MINUTES, MIN_SLEEP_MINUTES, clampSleepMinutes } from '@/utils/sleepTimer';
import NotchWheel from './NotchWheel';

const NOTCH_PX = 12;
const COUNT = MAX_SLEEP_MINUTES - MIN_SLEEP_MINUTES + 1;

const minutesAt = (notch: number) => notch + MIN_SLEEP_MINUTES;
const notchOf = (minutes: number) => clampSleepMinutes(minutes) - MIN_SLEEP_MINUTES;

/** The sleep timer's length, to the minute: the reader's own, not one of a list. */
const MinutesWheel: React.FC<{
  value: number;
  label: string;
  idle?: boolean;
  haptics?: boolean;
  onChange: (minutes: number) => void;
}> = ({ value, label, idle, haptics, onChange }) => (
  <NotchWheel
    notch={notchOf(value)}
    count={COUNT}
    notchPx={NOTCH_PX}
    label={label}
    value={{
      now: value,
      min: MIN_SLEEP_MINUTES,
      max: MAX_SLEEP_MINUTES,
      text: formatDuration(value * 60),
    }}
    kindOf={(notch) => {
      const minutes = minutesAt(notch);
      return minutes % 10 === 0 ? 'major' : minutes % 5 === 0 ? 'mid' : 'minor';
    }}
    textOf={(notch) => String(minutesAt(notch))}
    leap={(notch, dir) => {
      const minutes = minutesAt(notch);
      const next = dir > 0 ? Math.floor(minutes / 5) * 5 + 5 : Math.ceil(minutes / 5) * 5 - 5;
      return notchOf(next);
    }}
    idle={idle}
    haptics={haptics}
    onChange={(notch) => onChange(minutesAt(notch))}
  />
);

export default MinutesWheel;
