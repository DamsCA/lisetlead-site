import clsx from 'clsx';
import {
  IconCheck,
  IconChecked,
  IconDownload,
  IconInfo,
  IconUnchecked,
  IconUpload,
} from '@/components/icons/lisetlead';
import { READEST_CLOUD_ENABLED } from '@/services/features';
import { useEffect, useState } from 'react';

import { Book } from '@/types/book';
import { useEnv } from '@/context/EnvContext';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { LibraryCoverFitType, LibraryViewModeType } from '@/types/settings';
import { navigateToLogin } from '@/utils/nav';
import { formatAuthors, formatDescription, formatSeries } from '@/utils/book';
import ReadingProgress from './ReadingProgress';
import BookCover from '@/components/BookCover';
import { getReadFraction } from '../utils/continueReading';

interface BookItemProps {
  book: Book;
  mode: LibraryViewModeType;
  coverFit: LibraryCoverFitType;
  isSelectMode: boolean;
  bookSelected: boolean;
  transferProgress: number | null;
  handleBookUpload: (book: Book) => void;
  handleBookDownload: (book: Book, options?: { redownload?: boolean; queued?: boolean }) => void;
  showBookDetailsModal: (book: Book) => void;
}

/** A small round mark on a cover, as the lock of the Lis et Lead library. */
const SUR_LA_COUVERTURE =
  'absolute flex h-[26px] w-[26px] items-center justify-center rounded-full bg-black/65 text-white';

const BookItem: React.FC<BookItemProps> = ({
  book,
  mode,
  coverFit,
  isSelectMode,
  bookSelected,
  transferProgress,
  handleBookUpload,
  handleBookDownload,
  showBookDetailsModal,
}) => {
  const _ = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const { appService } = useEnv();
  const { settings } = useSettingsStore();
  const iconSize15 = useResponsiveSize(15);

  const [coverAspect, setCoverAspect] = useState<number | null>(null);
  useEffect(() => {
    setCoverAspect(null);
  }, [book.hash, book.metadata?.coverImageUrl, book.coverImageUrl]);

  const CELL_ASPECT_RATIO = 5 / 8;
  const fitCoverInGrid = mode === 'grid' && coverFit === 'fit' && coverAspect !== null;
  const shouldShrinkWidth = fitCoverInGrid && coverAspect! < CELL_ASPECT_RATIO;
  const bookitemMainStyle = fitCoverInGrid
    ? {
        aspectRatio: coverAspect!,
        ...(shouldShrinkWidth ? { width: `${(coverAspect! / CELL_ASPECT_RATIO) * 100}%` } : {}),
      }
    : undefined;

  const seriesText = formatSeries(book.metadata?.series, book.metadata?.seriesIndex);

  // Sent to the account by itself: in the grid, no mark on the cover for it.
  const nuage = !book.uploadedAt ? (
    mode === 'list' && settings.autoUpload && <IconUpload size={iconSize15} />
  ) : !book.downloadedAt ? (
    <IconDownload size={iconSize15} />
  ) : null;
  const transfert =
    transferProgress !== null ? (
      transferProgress === 100 ? null : (
        <div
          className='radial-progress'
          style={
            {
              '--value': transferProgress,
              '--size': `${iconSize15}px`,
              '--thickness': '2px',
            } as React.CSSProperties
          }
          role='progressbar'
        ></div>
      )
    ) : (
      READEST_CLOUD_ENABLED &&
      nuage && (
        <button
          aria-label={!book.uploadedAt ? _('Upload Book') : _('Download Book')}
          className='show-cloud-button -m-2 p-2'
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            if (!user) {
              navigateToLogin(router);
              return;
            }
            if (!book.uploadedAt) {
              handleBookUpload(book);
            } else if (!book.downloadedAt) {
              handleBookDownload(book, { queued: true });
            }
          }}
        >
          {nuage}
        </button>
      )
    );
  const fiche = !appService?.isMobile && (
    <button
      aria-label={_('Show Book Details')}
      className='show-detail-button -m-2 p-2 sm:opacity-0 sm:group-hover:opacity-100'
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => {
        showBookDetailsModal(book);
      }}
    >
      <div className='pt-[2px] sm:pt-[1px]'>
        <IconInfo size={iconSize15} />
      </div>
    </button>
  );
  const lu = book.readingStatus === 'finished' ? 1 : (getReadFraction(book) ?? 0);
  const part = book.readingStatus === 'unread' ? 0 : lu;

  return (
    <div
      role='none'
      className={clsx(
        'book-item flex',
        mode === 'grid' && 'flex-col',
        mode === 'list' && 'min-h-28 flex-row gap-4 overflow-hidden',
        mode === 'list' ? 'library-list-item' : 'library-grid-item',
        appService?.hasContextMenu ? 'cursor-pointer' : '',
      )}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className={clsx(
          'bookitem-main relative flex justify-center overflow-hidden',
          mode === 'grid'
            ? 'not-eink:shadow-[0_10px_18px_-10px_rgba(3,6,13,0.55)] rounded-[4px_9px_9px_4px]'
            : 'rounded',
          !fitCoverInGrid && (mode === 'grid' ? 'aspect-[5/8]' : 'aspect-[28/41]'),
          coverFit === 'crop' && mode === 'list' && 'shadow-md',
          mode === 'grid' && 'items-end',
          mode === 'list' && 'min-w-20 items-center',
        )}
        style={bookitemMainStyle}
      >
        <BookCover
          mode={mode}
          book={book}
          coverFit={coverFit}
          showSpine={false}
          imageClassName={mode === 'grid' ? 'rounded-[4px_9px_9px_4px]' : 'rounded shadow-md'}
          onAspectRatioChange={setCoverAspect}
        />
        {bookSelected && (
          <div className='absolute inset-0 bg-black opacity-30 transition-opacity duration-300'></div>
        )}
        {isSelectMode && (
          <div className='absolute bottom-1 right-1'>
            {bookSelected ? (
              <IconChecked className='fill-[#e8c06a] drop-shadow-sm' />
            ) : (
              <IconUnchecked className='fill-gray-300 drop-shadow-sm' />
            )}
          </div>
        )}
        {/* The cover alone in the grid: what there is to do or to know sits on it. */}
        {mode === 'grid' && !isSelectMode && (
          <>
            {transfert && (
              <span className={clsx(SUR_LA_COUVERTURE, 'bottom-1.5 start-1.5')}>{transfert}</span>
            )}
            {fiche && (
              <span
                className={clsx(
                  SUR_LA_COUVERTURE,
                  'end-1.5 top-1.5 sm:opacity-0 sm:focus-within:opacity-100 sm:group-hover:opacity-100',
                )}
              >
                {fiche}
              </span>
            )}
            {book.readingStatus === 'finished' && (
              <span className={clsx(SUR_LA_COUVERTURE, 'bottom-1.5 end-1.5 text-[#e8c06a]')}>
                <IconCheck size={13} aria-label={_('Finished')} />
              </span>
            )}
          </>
        )}
      </div>
      {mode === 'grid' && (
        // Its room is kept under every book: the next row starts at the same height.
        <div
          className={clsx(
            'bg-base-content/15 mt-2.5 h-1 w-full overflow-hidden rounded-full',
            !part && 'invisible',
            book.readingStatus === 'abandoned' && 'opacity-40',
          )}
          role='progressbar'
          aria-label={_('Reading Progress')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(part * 100)}
        >
          <div
            className='eink:bg-base-content h-full rounded-full bg-[#e8c06a]'
            style={{ width: `${Math.max(4, part * 100)}%` }}
          />
        </div>
      )}
      {mode === 'list' && (
        <div className='flex w-full flex-col gap-1 p-0'>
          <div className='flex min-w-0 flex-1 flex-col gap-1'>
            <h4 className='line-clamp-1 overflow-hidden text-ellipsis text-base font-semibold'>
              {book.title}
            </h4>
            <p className='text-neutral-content line-clamp-1 text-sm'>
              {formatAuthors(book.author, book.primaryLanguage) || ''}
            </p>
          </div>
          {seriesText && <p className='text-neutral-content line-clamp-1 text-sm'>{seriesText}</p>}
          <h4 className='text-neutral-content line-clamp-1 text-sm'>
            {formatDescription(book.metadata?.description)}
          </h4>
          <div
            className={clsx(
              'flex items-center',
              book.progress || book.readingStatus ? 'justify-between' : 'justify-end',
            )}
            style={{
              height: `${iconSize15}px`,
              minHeight: `${iconSize15}px`,
            }}
          >
            {(book.progress || book.readingStatus) && <ReadingProgress book={book} />}
            <div className='flex items-center justify-center gap-x-2'>
              {fiche}
              {transfert}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BookItem;
