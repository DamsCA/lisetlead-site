import clsx from 'clsx';
import { useTranslation } from '@/hooks/useTranslation';
import { LIBRARY_FILTERS, LibraryFilter } from '../utils/continueReading';

interface LibraryFilterChipsProps {
  filter: LibraryFilter;
  onChange: (filter: LibraryFilter) => void;
  className?: string;
}

/**
 * Round chips to narrow the shelf: in the sort and display menu (ViewMenu), and above
 * the books while one of them is on, so that nobody looks for the missing ones.
 */
const LibraryFilterChips: React.FC<LibraryFilterChipsProps> = ({ filter, onChange, className }) => {
  const _ = useTranslation();
  const labels: Record<LibraryFilter, string> = {
    all: _('All'),
    reading: _('Reading'),
    epub: 'EPUB',
    pdf: 'PDF',
  };

  return (
    <div
      role='group'
      aria-label={_('Filter Books')}
      className={clsx('flex flex-wrap gap-1.5', className)}
    >
      {LIBRARY_FILTERS.map((value) => (
        <button
          key={value}
          type='button'
          aria-pressed={value === filter}
          onClick={() => onChange(value)}
          className={clsx(
            'h-10 shrink-0 rounded-full px-3.5 text-sm transition-colors',
            value === filter
              ? 'bg-base-content text-base-100 font-bold'
              : 'text-base-content bg-base-content/5 font-semibold',
          )}
        >
          {labels[value]}
        </button>
      ))}
    </div>
  );
};

export default LibraryFilterChips;
