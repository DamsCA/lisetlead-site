import clsx from 'clsx';
import { IconBack, IconMenu, IconPin, IconPinned, IconSearch } from '@/components/icons/lisetlead';
import React, { useRef } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { useTrafficLight } from '@/hooks/useTrafficLight';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import Dropdown from '@/components/Dropdown';
import BookMenu from './BookMenu';
import SidebarToggler from '../SidebarToggler';

const SidebarHeader: React.FC<{
  bookKey: string;
  isPinned: boolean;
  isSearchBarVisible: boolean;
  onClose: () => void;
  onTogglePin: () => void;
  onToggleSearchBar: () => void;
}> = ({ bookKey, isPinned, isSearchBarVisible, onClose, onTogglePin, onToggleSearchBar }) => {
  const _ = useTranslation();
  const headerRef = useRef<HTMLDivElement>(null);
  const { isTrafficLightVisible } = useTrafficLight(headerRef);
  const iconSize15 = useResponsiveSize(15);
  const iconSize18 = useResponsiveSize(18);

  return (
    <div
      ref={headerRef}
      className={clsx(
        // 40 px buttons whose icons fall on the panel's edges, 16 px from the
        // screen, like the book, the chapters and their pages under them.
        'sidebar-header flex h-12 items-center justify-between pe-[7px]',
        isTrafficLightVisible ? 'ps-[7px] sm:ps-20' : 'ps-[7px]',
      )}
      dir='ltr'
    >
      <div className='flex items-center'>
        <button
          title={_('Close')}
          onClick={onClose}
          className='btn btn-ghost btn-circle flex h-10 min-h-10 w-10 hover:bg-transparent sm:hidden'
        >
          <IconBack size={iconSize18} />
        </button>
        <div className='hidden sm:flex'>
          <SidebarToggler bookKey={bookKey} />
        </div>
      </div>
      <div className='flex items-center gap-x-1 sm:gap-x-2'>
        <button
          title={isSearchBarVisible ? _('Hide Search Bar') : _('Show Search Bar')}
          aria-pressed={isSearchBarVisible}
          onClick={onToggleSearchBar}
          className={clsx(
            'btn btn-ghost btn-circle h-10 min-h-10 w-10 p-0',
            isSearchBarVisible && 'bg-[#e8c06a]/30',
          )}
        >
          <IconSearch size={iconSize18} className='text-base-content' />
        </button>
        <Dropdown
          label={_('Book Menu')}
          showTooltip={false}
          className={clsx(
            window.innerWidth < 640 ? 'dropdown-end' : 'dropdown-center',
            'dropdown-bottom',
          )}
          menuClassName={clsx('no-triangle mt-1', window.innerWidth < 640 ? '' : '!relative')}
          buttonClassName='btn btn-ghost btn-circle h-10 min-h-10 w-10 p-0'
          toggleButton={<IconMenu size={iconSize18} className='text-base-content' />}
        >
          <BookMenu />
        </Dropdown>
        <div className='hidden h-10 w-10 items-center justify-center sm:flex'>
          <button
            title={isPinned ? _('Unpin Sidebar') : _('Pin Sidebar')}
            onClick={onTogglePin}
            className={clsx(
              'sidebar-pin-btn btn btn-ghost btn-circle hidden h-8 min-h-8 w-8 sm:flex',
              isPinned && 'bg-[#e8c06a]/30',
            )}
          >
            {isPinned ? <IconPinned size={iconSize15} /> : <IconPin size={iconSize15} />}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SidebarHeader;
