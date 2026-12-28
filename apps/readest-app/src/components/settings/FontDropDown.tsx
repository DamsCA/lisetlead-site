import clsx from 'clsx';
import React, { useMemo, useState } from 'react';
import { FixedSizeList as List } from 'react-window';
import { MdArrowDropDown } from 'react-icons/md';
import { IconCheck } from '@/components/icons/lisetlead';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';

interface DropdownProps {
  family?: string;
  selected: string;
  options: { option: string; label?: string }[];
  moreOptions?: { option: string; label?: string }[];
  onSelect: (option: string) => void;
  onGetFontFamily: (option: string, family: string) => string;
}

/** A font, or the line that opens the phone's or the computer's own ones. */
type Row = { option: string; label?: string } | { title: string };

interface FontItemProps {
  index: number;
  style: React.CSSProperties;
  data: {
    rows: Row[];
    selected: string;
    onSelect: (option: string) => void;
    onGetFontFamily: (option: string, family: string) => string;
    family: string;
    iconSize: number;
  };
}

const FontItem: React.FC<FontItemProps> = ({ index, style, data }) => {
  const { rows, selected, onSelect, onGetFontFamily, family, iconSize } = data;
  const row = rows[index]!;

  if ('title' in row) {
    return (
      <li role='presentation' style={style} className='pointer-events-none'>
        <span className='flex h-10 items-end px-4 pb-1.5 text-xs font-medium opacity-60'>
          {row.title}
        </span>
      </li>
    );
  }

  return (
    <li role='option' aria-selected={selected === row.option} className='px-2' style={style}>
      <div
        role='button'
        tabIndex={0}
        onClick={() => onSelect(row.option)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            onSelect(row.option);
          }
        }}
        aria-label={row.label || row.option}
        className='flex h-10 w-full items-center gap-2 overflow-hidden !px-2 text-sm'
      >
        <span className='shrink-0' style={{ width: `${iconSize}px` }}>
          {selected === row.option && <IconCheck className='lel-accent-text' size={iconSize} />}
        </span>
        <span
          className='min-w-0 truncate text-start leading-snug'
          style={{ fontFamily: onGetFontFamily(row.option, family) }}
          title={row.label || row.option}
        >
          {row.label || row.option}
        </span>
      </div>
    </li>
  );
};

const FontDropdown: React.FC<DropdownProps> = ({
  family,
  selected,
  options,
  moreOptions,
  onSelect,
  onGetFontFamily,
}) => {
  const _ = useTranslation();
  const iconSize = useResponsiveSize(16);
  const allOptions = [...options, ...(moreOptions ?? [])];
  const selectedOption = allOptions.find((option) => option.option === selected) ?? allOptions[0]!;

  const ITEM_HEIGHT = 40;
  const MAX_HEIGHT = 320;
  // Where the list has room: always above its button, its first fonts ran out of
  // the sheet and could not be reached (28 Dec 2026).
  const [room, setRoom] = useState({ above: true, height: MAX_HEIGHT });
  const measureRoom = (button: HTMLElement) => {
    const box = button
      .closest('[data-overlayscrollbars-viewport], .overflow-y-auto')
      ?.getBoundingClientRect();
    if (!box?.height) return;
    const { top, bottom } = button.getBoundingClientRect();
    // The list's own padding, and a little air.
    const spare = 32;
    const above = top - box.top - spare;
    const below = Math.min(box.bottom, window.innerHeight) - bottom - spare;
    setRoom({
      above: above >= below,
      height: Math.max(ITEM_HEIGHT * 3, Math.min(MAX_HEIGHT, Math.max(above, below))),
    });
  };

  const rows = useMemo<Row[]>(
    () =>
      moreOptions?.length ? [...options, { title: _('System Fonts') }, ...moreOptions] : options,
    [options, moreOptions, _],
  );
  const height = Math.min(rows.length * ITEM_HEIGHT, room.height);
  const listData = useMemo(
    () => ({ rows, selected, onSelect, onGetFontFamily, family: family ?? '', iconSize }),
    [rows, selected, onSelect, onGetFontFamily, family, iconSize],
  );

  return (
    <div
      className={clsx(
        'dropdown dropdown-end max-w-full',
        room.above ? 'dropdown-top' : 'dropdown-bottom',
      )}
    >
      <button
        type='button'
        tabIndex={0}
        className='bg-base-content/[0.07] eink:border eink:border-base-content flex h-9 max-w-full items-center gap-1 rounded-full pe-2 ps-4 text-sm'
        onPointerDown={(e) => measureRoom(e.currentTarget)}
        onFocus={(e) => measureRoom(e.currentTarget)}
        onClick={(e) => e.currentTarget.focus()}
      >
        <span
          className='min-w-0 truncate leading-snug'
          style={{
            fontFamily: onGetFontFamily(selectedOption.option, family ?? ''),
          }}
        >
          {selectedOption.label}
        </span>
        <MdArrowDropDown aria-hidden='true' className='h-5 w-5 shrink-0 opacity-55' />
      </button>
      <ul
        role='listbox'
        tabIndex={0}
        className={clsx(
          'dropdown-content bgcolor-base-200 no-triangle menu rounded-box absolute z-[1] my-2 shadow',
          'inline w-64 max-w-[75vw] overflow-hidden !px-0',
        )}
      >
        <div style={{ height }}>
          <List
            width='100%'
            height={height}
            itemCount={rows.length}
            itemSize={ITEM_HEIGHT}
            itemData={listData}
            initialScrollOffset={Math.max(
              0,
              (rows.findIndex((row) => 'option' in row && row.option === selected) - 3) *
                ITEM_HEIGHT,
            )}
          >
            {FontItem}
          </List>
        </div>
      </ul>
    </div>
  );
};

export default FontDropdown;
