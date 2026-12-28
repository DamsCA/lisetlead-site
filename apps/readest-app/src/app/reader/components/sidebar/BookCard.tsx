import clsx from 'clsx';
import { useRef } from 'react';
import { IconInfo } from '@/components/icons/lisetlead';
import { Book } from '@/types/book';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { eventDispatcher } from '@/utils/event';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { formatAuthors, formatTitle } from '@/utils/book';
import BookCover from '@/components/BookCover';

const BookCard = ({ book }: { book: Book }) => {
  const { title, author } = book;
  const _ = useTranslation();
  const { isDarkMode } = useThemeStore();
  const iconSize18 = useResponsiveSize(18);
  const bookCoverRef = useRef<HTMLDivElement | null>(null);

  const showBookDetails = () => {
    eventDispatcher.dispatchSync('show-book-details', book);
  };

  return (
    <div className='flex h-20 w-full items-center gap-3'>
      <div
        ref={bookCoverRef}
        className={clsx(
          'aspect-[28/41] max-h-16 w-11 shrink-0 overflow-hidden rounded-md shadow-md',
          isDarkMode ? 'mix-blend-screen' : 'mix-blend-multiply',
        )}
      >
        <BookCover
          book={book}
          mode='list'
          coverFit='crop'
          imageClassName='rounded-md'
          onImageError={() => (bookCoverRef.current!.style.display = 'none')}
        />
      </div>
      <div className='min-w-0 flex-1'>
        <h4 className='line-clamp-2 text-[0.95rem] font-semibold leading-snug'>
          {formatTitle(title).replace(/\u00A0/g, ' ')}
        </h4>
        <p className='mt-0.5 truncate text-xs opacity-75'>{formatAuthors(author)}</p>
      </div>
      <button
        className='btn btn-ghost btn-circle -me-[9px] h-10 min-h-10 w-10 p-0 transition-colors'
        aria-label={_('More Info')}
        onClick={showBookDetails}
      >
        <IconInfo size={iconSize18} className='text-base-content' />
      </button>
    </div>
  );
};

export default BookCard;
