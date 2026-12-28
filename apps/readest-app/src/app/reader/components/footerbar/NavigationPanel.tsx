import React, { useCallback, useEffect, useState } from 'react';
import {
  IconFirst,
  IconLast,
  IconNext,
  IconPrevious,
  IconRedo,
  IconUndo,
} from '@/components/icons/lisetlead';
import { useReaderStore } from '@/store/readerStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useBookProgress } from '@/store/readerProgressStore';
import { useTranslation } from '@/hooks/useTranslation';
import { NavigationHandlers } from './types';
import { getNavigationIcon } from './utils';
import { DockPanel } from './DockPanel';

interface NavigationPanelProps {
  bookKey: string;
  actionTab: string;
  progressFraction: number;
  progressValid: boolean;
  navigationHandlers: NavigationHandlers;
  bottomOffset: string;
  forceMobileLayout: boolean;
}

/** A step in the book: an arrow, and what it jumps over. */
const Step: React.FC<{
  label: string;
  caption: string;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ label, caption, onClick, children }) => (
  <button
    type='button'
    aria-label={label}
    title={label}
    onClick={onClick}
    className='bg-base-content/[0.045] eink:border eink:border-base-content flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl active:scale-95'
  >
    {children}
    <span className='text-[11px] leading-4 opacity-75'>{caption}</span>
  </button>
);

/** Going back or forth in what was read: said in words, dimmed when there is nowhere to go. */
const Return: React.FC<{
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}> = ({ onClick, disabled, children }) => (
  <button
    type='button'
    onClick={onClick}
    disabled={disabled}
    className='flex h-9 items-center gap-2 rounded-full px-2 text-sm font-medium transition-opacity active:scale-95 disabled:opacity-35'
  >
    {children}
  </button>
);

/** Where one is in the book: the chapter, the page, and how to go elsewhere. */
export const NavigationPanel: React.FC<NavigationPanelProps> = ({
  bookKey,
  actionTab,
  progressFraction,
  progressValid,
  navigationHandlers,
  bottomOffset,
  forceMobileLayout,
}) => {
  const _ = useTranslation();
  const { getView, getViewSettings } = useReaderStore();
  const { getBookData } = useBookDataStore();
  const progress = useBookProgress(bookKey);
  const view = getView(bookKey);
  const viewSettings = getViewSettings(bookKey);
  const bookData = getBookData(bookKey);
  const open = actionTab === 'progress';

  const pages = bookData?.isFixedLayout ? progress?.section : progress?.pageinfo;
  const total = pages?.total ?? 0;
  const page = (pages?.current ?? 0) + 1;

  // Where the finger holds the thumb, in percent; kept until the page got there.
  const [held, setHeld] = useState<number | null>(null);
  useEffect(() => setHeld(null), [progressFraction]);
  const percent = held ?? (progressValid ? progressFraction * 100 : 0);
  const shownPage = held === null ? page : Math.max(1, Math.round((held / 100) * total));

  // The page left when travelling from here: one touch brings back to it, however
  // many places the finger went through.
  const [left, setLeft] = useState<{ location: string; page: number } | null>(null);
  useEffect(() => {
    if (!open) setLeft(null);
  }, [open]);
  const leave = useCallback(() => {
    const location = progress?.location;
    if (location) setLeft((before) => before ?? { location, page });
  }, [progress?.location, page]);

  const comeBack = () => {
    if (!left) return navigationHandlers.onGoBack();
    void view?.goTo(left.location);
    setLeft(null);
  };
  const travel = (go: () => void) => () => {
    leave();
    go();
  };
  const rtl = viewSettings?.rtl;
  const lu = String(Math.min(1, Math.max(0, percent / 100)));

  return (
    <DockPanel
      open={open}
      label={_('Progress')}
      bottomOffset={bottomOffset}
      forceMobileLayout={forceMobileLayout}
    >
      <div className='flex flex-col gap-1'>
        <div className='flex items-start justify-between gap-4 px-1'>
          <p className='font-display line-clamp-2 min-w-0 break-words text-[1.05rem] font-semibold leading-snug'>
            {progress?.sectionLabel || bookData?.book?.title}
          </p>
          <p className='font-display shrink-0 text-[1.05rem] font-semibold tabular-nums leading-snug'>
            {Math.round(percent)} %
          </p>
        </div>
        <input
          type='range'
          min={0}
          max={100}
          step={1}
          value={Math.round(percent)}
          aria-label={_('Reading Progress')}
          aria-valuetext={`${Math.round(percent)} %`}
          dir={rtl ? 'rtl' : undefined}
          onChange={(e) => {
            const value = Number(e.target.value);
            leave();
            setHeld(value);
            navigationHandlers.onProgressChange(value);
          }}
          className='lel-timeline block w-full'
          style={{ '--lu': lu, '--pret': lu } as React.CSSProperties}
        />
        {total > 0 && (
          <p className='px-1 text-sm tabular-nums opacity-70'>
            {_('Page {{current}} of {{total}}', { current: shownPage, total })}
          </p>
        )}
      </div>
      <div className='grid grid-cols-4 gap-2'>
        <Step
          label={_('Previous Section')}
          caption={_('Chapter')}
          onClick={travel(navigationHandlers.onPrevSection)}
        >
          {getNavigationIcon(rtl, <IconFirst size={20} />, <IconLast size={20} />)}
        </Step>
        <Step
          label={_('Previous Page')}
          caption={_('Page')}
          onClick={navigationHandlers.onPrevPage}
        >
          {getNavigationIcon(rtl, <IconPrevious size={20} />, <IconNext size={20} />)}
        </Step>
        <Step label={_('Next Page')} caption={_('Page')} onClick={navigationHandlers.onNextPage}>
          {getNavigationIcon(rtl, <IconNext size={20} />, <IconPrevious size={20} />)}
        </Step>
        <Step
          label={_('Next Section')}
          caption={_('Chapter')}
          onClick={travel(navigationHandlers.onNextSection)}
        >
          {getNavigationIcon(rtl, <IconLast size={20} />, <IconFirst size={20} />)}
        </Step>
      </div>
      <div className='-my-1 flex items-center justify-between gap-3'>
        <Return onClick={comeBack} disabled={!left && !view?.history.canGoBack}>
          {getNavigationIcon(rtl, <IconUndo size={18} />, <IconRedo size={18} />)}
          {left ? _('Back to page {{page}}', { page: left.page }) : _('Go Back')}
        </Return>
        <Return onClick={navigationHandlers.onGoForward} disabled={!view?.history.canGoForward}>
          {_('Go Forward')}
          {getNavigationIcon(rtl, <IconRedo size={18} />, <IconUndo size={18} />)}
        </Return>
      </div>
    </DockPanel>
  );
};
