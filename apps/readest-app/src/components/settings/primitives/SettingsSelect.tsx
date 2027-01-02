import clsx from 'clsx';
import React from 'react';
import { MdArrowDropDown } from 'react-icons/md';

interface SettingsSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SettingsSelectProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  options: SettingsSelectOption[];
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * The choice of a settings row: its value, then the arrow, on the trailing edge.
 *
 * The phone's own list opens from a `<select>` laid over them, invisible. Shown,
 * a select is as wide as its longest option: « Français » went under its label
 * for want of room, and « IA (traduction naturelle) » ran off the screen (28 Dec
 * 2026). This one takes the width of what is chosen, and shortens it at worst.
 */
const SettingsSelect: React.FC<SettingsSelectProps> = ({
  value,
  onChange,
  options,
  disabled,
  ariaLabel,
}) => {
  const chosen = options.find((opt) => opt.value === value) ?? options[0];
  return (
    <div
      className={clsx(
        'relative ms-auto flex h-9 min-w-0 max-w-full items-center rounded-lg ps-2',
        'focus-within:bg-base-content/[0.06]',
        disabled && 'opacity-50',
      )}
    >
      <span aria-hidden='true' className='min-w-0 truncate'>
        {chosen?.label}
      </span>
      <MdArrowDropDown
        aria-hidden='true'
        className='text-base-content/55 -me-1 h-5 w-5 flex-shrink-0'
      />
      <select
        value={value}
        onChange={onChange}
        onKeyDown={(e) => e.stopPropagation()}
        disabled={disabled}
        aria-label={ariaLabel}
        // 16 px: under that, Safari zooms the page on a select.
        className='absolute inset-0 h-full w-full cursor-pointer appearance-none text-base opacity-0 disabled:cursor-not-allowed'
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};

export default SettingsSelect;
