import React from 'react';
import { getLocale } from '@/utils/misc';
import { NOTCH_COUNT, formatRate, notchToRate, rateToNotch, stepRate } from '@/utils/ttsPlayer';
import NotchWheel from './NotchWheel';

const NOTCH_PX = 12;

/** The speed, one notch per hundredth: with Fish the sentence being read changes
 * speed as the wheel turns. */
const SpeedWheel: React.FC<{
  value: number;
  label: string;
  haptics?: boolean;
  onChange: (rate: number) => void;
}> = ({ value, label, haptics, onChange }) => {
  const locale = getLocale();
  const decimal = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  return (
    <NotchWheel
      notch={rateToNotch(value)}
      count={NOTCH_COUNT}
      notchPx={NOTCH_PX}
      label={label}
      value={{
        now: value,
        min: notchToRate(0),
        max: notchToRate(NOTCH_COUNT - 1),
        text: formatRate(value, locale),
      }}
      kindOf={(notch) => (notch % 10 === 0 ? 'major' : notch % 5 === 0 ? 'mid' : 'minor')}
      textOf={(notch) => decimal.format(notchToRate(notch))}
      leap={(notch, dir) => rateToNotch(stepRate(notchToRate(notch), dir))}
      haptics={haptics}
      onChange={(notch) => onChange(notchToRate(notch))}
    />
  );
};

export default SpeedWheel;
