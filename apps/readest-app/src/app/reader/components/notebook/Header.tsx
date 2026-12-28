import clsx from 'clsx';
import React from 'react';

import { IconBack, IconPin, IconPinned, IconSearch } from '@/components/icons/lisetlead';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';

const NotebookHeader: React.FC<{
  isPinned: boolean;
  isSearchBarVisible: boolean;
  handleClose: () => void;
  handleTogglePin: () => void;
  handleToggleSearchBar: () => void;
  showSearchButton?: boolean;
}> = ({
  isPinned,
  isSearchBarVisible,
  handleClose,
  handleTogglePin,
  handleToggleSearchBar,
  showSearchButton = true,
}) => {
  const _ = useTranslation();
  const iconSize15 = useResponsiveSize(15);
  const iconSize18 = useResponsiveSize(18);
  return (
    <div
      className='notebook-header relative flex h-12 items-center justify-between px-[7px]'
      dir='ltr'
    >
      <div className='pointer-events-none absolute inset-0 flex items-center justify-center'>
        <h2 className='notebook-title text-[0.95rem] font-semibold'>{_('Notebook')}</h2>
      </div>
      <div className='relative flex items-center'>
        <button
          title={isPinned ? _('Unpin Notebook') : _('Pin Notebook')}
          onClick={handleTogglePin}
          className={clsx(
            'btn btn-ghost btn-circle hidden h-8 min-h-8 w-8 sm:flex',
            isPinned && 'bg-[#e8c06a]/30',
          )}
        >
          {isPinned ? <IconPinned size={iconSize15} /> : <IconPin size={iconSize15} />}
        </button>
        <button
          title={_('Close')}
          onClick={handleClose}
          className='btn btn-ghost btn-circle flex h-10 min-h-10 w-10 hover:bg-transparent sm:hidden'
        >
          <IconBack size={iconSize18} />
        </button>
      </div>
      {showSearchButton && (
        <button
          title={isSearchBarVisible ? _('Hide Search Bar') : _('Show Search Bar')}
          aria-pressed={isSearchBarVisible}
          onClick={handleToggleSearchBar}
          className={clsx(
            'btn btn-ghost btn-circle relative h-10 min-h-10 w-10 p-0',
            isSearchBarVisible && 'bg-[#e8c06a]/30',
          )}
        >
          <IconSearch size={iconSize18} />
        </button>
      )}
    </div>
  );
};

export default NotebookHeader;
