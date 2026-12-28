import clsx from 'clsx';
import React, { useCallback } from 'react';
import { IconNext, IconReading } from '@/components/icons/lisetlead';
import { TOCItem } from '@/libs/document';
import { useTranslation } from '@/hooks/useTranslation';
import { getContentMd5 } from '@/utils/misc';

// The names of a level start on one line, 16 px from the screen (8 px of the
// row's own), each level 16 px further in; the pages end on one line too.
const LEVEL = 16;
const ROW_START = 8;

// Lis et Lead's caret, turning down when the part is open.
const createExpanderIcon = (isExpanded: boolean) => {
  return (
    <IconNext
      aria-hidden='true'
      focusable='false'
      size={16}
      className={clsx(
        'text-base-content/70 transform transition-transform duration-200',
        isExpanded ? 'rotate-90' : 'rotate-0',
      )}
    />
  );
};

// The page, at the row's end: every number ends on the same line.
const PAGE_CLASS = 'min-w-9 shrink-0 ps-2 text-end text-[13px] tabular-nums opacity-70';

export interface FlatTOCItem {
  item: TOCItem;
  depth: number;
  index: number;
  isExpanded?: boolean;
}

// Synthetic row injected right under the active TOC item to surface the
// current reading page (see buildTOCDisplayItems).
export interface CurrentPositionItem {
  isCurrentPosition: true;
  depth: number;
  page: number;
}

export type TOCDisplayItem = FlatTOCItem | CurrentPositionItem;

export const isCurrentPositionItem = (item: TOCDisplayItem): item is CurrentPositionItem =>
  'isCurrentPosition' in item;

// Insert a "current position" row immediately after the active TOC item so the
// reader can see exactly how far they've progressed within the highlighted
// section. The row sits one level deeper than the active item. Inserting it
// *after* the active item leaves that item's index untouched, so the auto-scroll
// logic in TOCView keeps targeting the right row.
export const buildTOCDisplayItems = (
  flatItems: FlatTOCItem[],
  activeHref: string | null,
  currentPage: number | null | undefined,
): TOCDisplayItem[] => {
  if (!activeHref || currentPage == null) return flatItems;
  const activeIndex = flatItems.findIndex((f) => f.item.href === activeHref);
  if (activeIndex === -1) return flatItems;
  const currentRow: CurrentPositionItem = {
    isCurrentPosition: true,
    depth: flatItems[activeIndex]!.depth + 1,
    page: currentPage,
  };
  const result: TOCDisplayItem[] = flatItems.slice();
  result.splice(activeIndex + 1, 0, currentRow);
  return result;
};

const TOCItemView = React.memo<{
  bookKey: string;
  flatItem: FlatTOCItem;
  itemSize?: number;
  isActive: boolean;
  onToggleExpand: (item: TOCItem) => void;
  onItemClick: (item: TOCItem) => void;
}>(({ flatItem, itemSize, isActive, onToggleExpand, onItemClick }) => {
  const { item, depth } = flatItem;

  const pageNumber = item.location
    ? item.location.current + 1
    : item.index !== undefined
      ? item.index + 1
      : null;
  const ariaLabel = item.label
    ? pageNumber !== null
      ? `${item.label}, ${pageNumber}`
      : item.label
    : undefined;

  const handleToggleExpand = useCallback(
    (event: React.MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      onToggleExpand(item);
    },
    [item, onToggleExpand],
  );

  const handleClickItem = useCallback(
    (event: React.MouseEvent | React.KeyboardEvent) => {
      event.preventDefault();
      onItemClick(item);
    },
    [item, onItemClick],
  );

  return (
    <div
      tabIndex={0}
      role='treeitem'
      onClick={item.href ? handleClickItem : undefined}
      onKeyDown={item.href ? (e) => e.key === 'Enter' && handleClickItem(e) : undefined}
      aria-label={ariaLabel}
      aria-current={isActive ? 'page' : undefined}
      aria-expanded={item.subitems ? (flatItem.isExpanded ? 'true' : 'false') : undefined}
      aria-selected={isActive ? 'true' : 'false'}
      data-href={item.href ? getContentMd5(item.href) : undefined}
      className={clsx(
        'flex min-h-12 w-full cursor-pointer items-center rounded-2xl pe-2 transition-colors sm:min-h-10',
        'sm:hover:bg-base-content/[0.05]',
        isActive && 'font-semibold',
      )}
      style={{
        height: itemSize ? `${itemSize}px` : 'auto',
        paddingInlineStart: `${ROW_START + depth * LEVEL}px`,
      }}
    >
      <div className='min-w-0 flex-1 break-words py-1.5 leading-snug'>{item.label}</div>
      {item.subitems && (
        <button
          onClick={handleToggleExpand}
          onKeyDown={(e) => {
            e.stopPropagation();
          }}
          aria-label={flatItem.isExpanded ? `Collapse ${item.label}` : `Expand ${item.label}`}
          className='flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full sm:h-9 sm:w-9'
        >
          {createExpanderIcon(flatItem.isExpanded || false)}
        </button>
      )}
      {(item.location || item.index !== undefined) && (
        <div aria-hidden='true' className={PAGE_CLASS}>
          {item.location ? item.location.current + 1 : item.index + 1}
        </div>
      )}
    </div>
  );
});

TOCItemView.displayName = 'TOCItemView';

interface ListRowProps {
  bookKey: string;
  flatItem: FlatTOCItem;
  itemSize?: number;
  activeHref: string | null;
  onToggleExpand: (item: TOCItem) => void;
  onItemClick: (item: TOCItem) => void;
}

export const StaticListRow: React.FC<ListRowProps> = ({
  bookKey,
  flatItem,
  itemSize,
  activeHref,
  onToggleExpand,
  onItemClick,
}) => {
  const isActive = activeHref === flatItem.item.href;

  return (
    <div className='w-full px-2 py-0.5' title={flatItem.item.label || ''}>
      <TOCItemView
        bookKey={bookKey}
        flatItem={flatItem}
        itemSize={itemSize}
        isActive={isActive}
        onToggleExpand={onToggleExpand}
        onItemClick={onItemClick}
      />
    </div>
  );
};

export const CurrentPositionRow: React.FC<{
  depth: number;
  page: number;
  onClick?: () => void;
}> = ({ depth, page, onClick }) => {
  const _ = useTranslation();
  const label = _('Current position');

  const handleClick = useCallback(
    (event: React.MouseEvent | React.KeyboardEvent) => {
      event.preventDefault();
      onClick?.();
    },
    [onClick],
  );

  return (
    <div className='w-full px-2 py-0.5' title={label}>
      <div
        tabIndex={onClick ? 0 : undefined}
        role='treeitem'
        aria-current='true'
        aria-label={`${label}, ${page}`}
        onClick={onClick ? handleClick : undefined}
        onKeyDown={onClick ? (e) => e.key === 'Enter' && handleClick(e) : undefined}
        className={clsx(
          'flex min-h-11 w-full items-center rounded-2xl pe-2 sm:min-h-10',
          'text-bold-in-eink text-base-content bg-[#e8c06a]/25 font-semibold',
          onClick && 'cursor-pointer',
        )}
        style={{ paddingInlineStart: `${ROW_START + depth * LEVEL}px` }}
      >
        <IconReading className='h-[18px] w-[18px] shrink-0' aria-hidden='true' />
        <div className='ms-2 min-w-0 flex-1 break-words'>{label}</div>
        <div aria-hidden='true' className={clsx(PAGE_CLASS, '!opacity-100')}>
          {page}
        </div>
      </div>
    </div>
  );
};
