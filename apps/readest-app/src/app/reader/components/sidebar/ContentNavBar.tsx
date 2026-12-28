import clsx from 'clsx';
import React from 'react';
import { IoIosList } from 'react-icons/io';

import { Insets } from '@/types/misc';
import { IconBack, IconClose, IconNext } from '@/components/icons/lisetlead';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useReaderStore } from '@/store/readerStore';
import { BAR_AIR, BAR_HEIGHT, barBottom } from '../barPlace';
import { RoundButton } from '../parts';

interface ContentNavBarProps {
  bookKey: string;
  gridInsets: Insets;
  title: string;
  section?: string;
  progress?: number; // 0 to 1, where 1 means complete
  showListButton?: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
  previousLabel?: string;
  nextLabel?: string;
  previousTitle?: string;
  nextTitle?: string;
  showResultsTitle?: string;
  closeTitle?: string;
  onShowResults?: () => void;
  onClose: () => void;
  onPrevious: () => void;
  onNext: () => void;
}

/**
 * From one result to the next, over the page: the same capsule as the voice's
 * player, and above it while the voice reads.
 */
const ContentNavBar: React.FC<ContentNavBarProps> = ({
  bookKey,
  gridInsets,
  title,
  section,
  progress,
  showListButton = true,
  hasPrevious,
  hasNext,
  previousTitle,
  nextTitle,
  showResultsTitle,
  closeTitle,
  onShowResults,
  onClose,
  onPrevious,
  onNext,
}) => {
  const { appService } = useEnv();
  const _ = useTranslation();
  const { getViewSettings, getViewState } = useReaderStore();
  const viewSettings = getViewSettings(bookKey);

  const showSection = appService?.isMobile || !viewSettings?.showHeader;
  const overPlayer = !!getViewState(bookKey)?.ttsEnabled && !!viewSettings?.showTTSBar;
  const bottom =
    barBottom(gridInsets.bottom, appService?.isAndroidApp) +
    (overPlayer ? BAR_HEIGHT + BAR_AIR : 0);
  const canShowList = showListButton && !!onShowResults;

  return (
    <div
      className='results-nav-bar pointer-events-none absolute inset-x-0 z-20 mx-auto flex justify-center px-3 sm:w-[440px]'
      style={{ bottom: `${bottom}px` }}
    >
      <div
        className={clsx(
          'lel-player text-base-content pointer-events-auto relative flex w-full items-center px-1.5',
          'eink:border-base-content eink:bg-base-100 eink:border rounded-[1.875rem]',
        )}
        style={{ height: `${BAR_HEIGHT}px` }}
      >
        {progress !== undefined && progress < 1 && (
          <div
            aria-hidden='true'
            className='bg-base-content/10 pointer-events-none absolute inset-x-[1.875rem] top-0 h-[3px] overflow-hidden rounded-full'
          >
            <div
              className='eink:bg-base-content absolute inset-y-0 left-0 bg-[#e8c06a] transition-[width] duration-300'
              style={{ width: `${progress * 100}%` }}
            />
          </div>
        )}
        <RoundButton
          label={previousTitle || _('Previous')}
          onClick={onPrevious}
          disabled={!hasPrevious}
        >
          <IconBack size={22} className='rtl:-scale-x-100' />
        </RoundButton>
        <button
          type='button'
          title={canShowList ? showResultsTitle || _('Show Results') : undefined}
          aria-label={canShowList ? showResultsTitle || _('Show Results') : undefined}
          onClick={onShowResults}
          disabled={!canShowList}
          className='flex h-full min-w-0 flex-1 items-center justify-center gap-2 px-1 active:scale-[0.99]'
        >
          {canShowList && (
            <IoIosList size={20} aria-hidden='true' className='shrink-0 opacity-60' />
          )}
          <span className='flex min-w-0 flex-col text-start'>
            <span className='truncate text-[15px] font-semibold leading-5'>{title}</span>
            {section && showSection && (
              <span className='truncate text-xs leading-4 opacity-65'>{section}</span>
            )}
          </span>
        </button>
        <RoundButton label={nextTitle || _('Next')} onClick={onNext} disabled={!hasNext}>
          <IconNext size={22} className='rtl:-scale-x-100' />
        </RoundButton>
        <span aria-hidden='true' className='bg-base-content/10 mx-0.5 h-6 w-px shrink-0' />
        <RoundButton label={closeTitle || _('Close')} onClick={onClose}>
          <IconClose size={18} />
        </RoundButton>
      </div>
    </div>
  );
};

export default ContentNavBar;
