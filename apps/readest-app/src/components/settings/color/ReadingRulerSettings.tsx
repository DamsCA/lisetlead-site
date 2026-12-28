import clsx from 'clsx';
import React from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { stubTranslation as _s } from '@/utils/misc';
import { ReadingRulerColor } from '@/types/book';
import { BoxedList, SettingsRow, SettingsSwitchRow } from '../primitives';
import NumberInput from '../NumberInput';

interface ReadingRulerSettingsProps {
  enabled: boolean;
  lines: number;
  opacity: number;
  color: ReadingRulerColor;
  onEnabledChange: (enabled: boolean) => void;
  onLinesChange: (lines: number) => void;
  onOpacityChange: (opacity: number) => void;
  onColorChange: (color: ReadingRulerColor) => void;
  'data-setting-id'?: string;
}

const RULER_COLORS: { value: ReadingRulerColor; name: string; className: string }[] = [
  { value: 'transparent', name: _s('No color'), className: 'border-base-content/30 border' },
  { value: 'yellow', name: _s('yellow'), className: 'bg-yellow-400' },
  { value: 'green', name: _s('green'), className: 'bg-green-400' },
  { value: 'blue', name: _s('blue'), className: 'bg-blue-400' },
  { value: 'rose', name: _s('pink'), className: 'bg-rose-400' },
];

const ReadingRulerSettings: React.FC<ReadingRulerSettingsProps> = ({
  enabled,
  lines,
  opacity,
  color,
  onEnabledChange,
  onLinesChange,
  onOpacityChange,
  onColorChange,
  'data-setting-id': dataSettingId,
}) => {
  const _ = useTranslation();

  return (
    <BoxedList title={_('Reading Ruler')} data-setting-id={dataSettingId}>
      <SettingsSwitchRow
        label={_('Enable Reading Ruler')}
        checked={enabled}
        onChange={() => onEnabledChange(!enabled)}
      />
      {/* NumberInput renders its own legacy `config-item` row — h-14
          matches the SettingsRow's min-h-14 so it visually rhymes with
          the rows above and below. */}
      <NumberInput
        label={_('Lines to Highlight')}
        value={lines}
        onChange={onLinesChange}
        disabled={!enabled}
        min={1}
        max={6}
        step={1}
      />
      <SettingsRow label={_('Ruler Color')}>
        <div className='-me-1.5 flex' role='radiogroup' aria-label={_('Ruler Color')}>
          {RULER_COLORS.map(({ value, name, className }) => (
            <button
              key={value}
              type='button'
              role='radio'
              aria-checked={color === value}
              aria-label={_(name)}
              title={_(name)}
              disabled={!enabled}
              onClick={() => onColorChange(value)}
              className='flex h-9 w-9 items-center justify-center disabled:opacity-40'
            >
              <span
                className={clsx(
                  'relative h-6 w-6 overflow-hidden rounded-full',
                  className,
                  color === value && 'ring-offset-base-100 ring-2 ring-[#e8c06a] ring-offset-2',
                )}
              >
                {value === 'transparent' && (
                  <span
                    aria-hidden='true'
                    className='bg-base-content/40 absolute left-1/2 top-0 h-full w-px rotate-45'
                  />
                )}
              </span>
            </button>
          ))}
        </div>
      </SettingsRow>
      <NumberInput
        label={_('Opacity')}
        value={opacity}
        onChange={onOpacityChange}
        disabled={!enabled}
        min={0.1}
        max={0.9}
        step={0.1}
      />
    </BoxedList>
  );
};

export default ReadingRulerSettings;
