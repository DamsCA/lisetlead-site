import React, { useEffect, useState } from 'react';
import { IconMinus, IconPlus } from '@/components/icons/lisetlead';
import { useTranslation } from '@/hooks/useTranslation';
import { RoundButton } from '../parts';

interface AdjusterProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value as it is written beside its name. */
  format: (value: number) => string;
  onChange: (value: number) => void;
  /** The signs at both ends, − and + by default. */
  less?: React.ReactNode;
  more?: React.ReactNode;
  /** A curve between the value and the thumb's place, from 0 to 1. */
  toPlace?: (value: number) => number;
  fromPlace?: (place: number) => number;
}

const PLACES = 100;

/**
 * One thing to set: its name, its value, and the line between − and +. (Three
 * lines all marked « Petit … Grand » said nothing of what they changed.)
 */
export const Adjuster: React.FC<AdjusterProps> = ({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
  less,
  more,
  toPlace,
  fromPlace,
}) => {
  const _ = useTranslation();
  // What the finger holds; the page catches up behind it.
  const [held, setHeld] = useState(value);
  useEffect(() => setHeld(value), [value]);

  const apply = (next: number) => {
    // 1.7000000000000002 is 1.7.
    const kept = Number(Math.min(max, Math.max(min, next)).toFixed(2));
    if (kept === held) return;
    setHeld(kept);
    onChange(kept);
  };
  const place = toPlace ? toPlace(held) : (held - min) / (max - min);
  const lu = String(Math.min(1, Math.max(0, place)));

  return (
    <div role='group' aria-label={label} className='flex w-full flex-col gap-1'>
      <div className='flex items-baseline justify-between gap-3 px-1 text-[0.95rem] leading-5'>
        <span>{label}</span>
        <span className='font-semibold tabular-nums'>{format(held)}</span>
      </div>
      <div className='flex items-center gap-3'>
        <RoundButton
          label={`${_('Decrease')} : ${label}`}
          onClick={() => apply(held - step)}
          disabled={held <= min}
          className='bg-base-content/[0.06] h-9 w-9'
        >
          {less ?? <IconMinus size={16} />}
        </RoundButton>
        <input
          type='range'
          aria-label={label}
          aria-valuetext={format(held)}
          min={fromPlace ? 0 : min}
          max={fromPlace ? PLACES : max}
          step={fromPlace ? 1 : step}
          value={fromPlace ? Math.round(place * PLACES) : held}
          onChange={(e) => {
            const at = Number(e.target.value);
            apply(fromPlace ? Math.round(fromPlace(at / PLACES) / step) * step : at);
          }}
          className='lel-timeline min-w-0 flex-1'
          style={{ '--lu': lu, '--pret': lu } as React.CSSProperties}
        />
        <RoundButton
          label={`${_('Increase')} : ${label}`}
          onClick={() => apply(held + step)}
          disabled={held >= max}
          className='bg-base-content/[0.06] h-9 w-9'
        >
          {more ?? <IconPlus size={16} />}
        </RoundButton>
      </div>
    </div>
  );
};
