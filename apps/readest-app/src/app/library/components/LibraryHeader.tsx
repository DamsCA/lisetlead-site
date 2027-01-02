import clsx from 'clsx';
import {
  IconClose,
  IconMenu,
  IconPlus,
  IconSearch,
  IconSort,
  IconSelect,
  IconSelected,
} from '@/components/icons/lisetlead';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

import { useEnv } from '@/context/EnvContext';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useLibraryStore } from '@/store/libraryStore';
import { useTrafficLight } from '@/hooks/useTrafficLight';
import { APP_DISPLAY_NAME } from '@/services/constants';
import { debounce } from '@/utils/debounce';
import useShortcuts from '@/hooks/useShortcuts';
import WindowButtons from '@/components/WindowButtons';
import Dropdown from '@/components/Dropdown';
import SettingsMenu from './SettingsMenu';
import ImportMenu from './ImportMenu';
import { BoutonAnnonces } from '@/components/Annonces';
import { ensureLibraryFilter } from '../utils/continueReading';
import type { Vue } from '../utils/vues';
import ViewMenu from './ViewMenu';

interface LibraryHeaderProps {
  vue: Vue;
  isSelectMode: boolean;
  isSelectAll: boolean;
  onPullLibrary: () => void;
  onImportBooksFromFiles: () => void;
  onImportBooksFromDirectory?: () => void;
  onImportBookFromUrl?: () => void;
  onOpenCatalogManager: () => void;
  onToggleSelectMode: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
}

const ROUND_BUTTON =
  'text-base-content hover:bg-base-content/5 flex h-11 min-h-11 w-11 items-center justify-center rounded-full border-0 bg-transparent p-0';

/**
 * The library's top bar. On « Lire »: the app's name, the news and the menu. On
 * « Livres »: search, selection (on wide screens), sorting and filters in one button,
 * and "+" to add books. The search field opens under the bar only when it is wanted.
 */
const LibraryHeader: React.FC<LibraryHeaderProps> = ({
  vue,
  isSelectMode,
  isSelectAll,
  onPullLibrary,
  onImportBooksFromFiles,
  onImportBooksFromDirectory,
  onImportBookFromUrl,
  onOpenCatalogManager,
  onToggleSelectMode,
  onSelectAll,
  onDeselectAll,
}) => {
  const _ = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { appService } = useEnv();
  const { systemUIVisible, statusBarHeight, safeAreaInsets: insets } = useThemeStore();
  const { currentBookshelf } = useLibraryStore();
  const [searchQuery, setSearchQuery] = useState(searchParams?.get('q') ?? '');
  const [isSearchOpen, setIsSearchOpen] = useState(() => !!searchParams?.get('q'));

  const headerRef = useRef<HTMLDivElement>(null);
  const { isTrafficLightVisible } = useTrafficLight(headerRef);

  useShortcuts({
    onToggleSelectMode,
  });

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debouncedUpdateQueryParam = useCallback(
    debounce((value: string) => {
      const params = new URLSearchParams(searchParams?.toString());
      if (value) {
        params.set('q', value);
      } else {
        params.delete('q');
      }
      router.push(`?${params.toString()}`);
    }, 500),
    [searchParams],
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    setSearchQuery(newQuery);
    debouncedUpdateQueryParam(newQuery);
  };

  // Away from the books, nothing is being searched any more.
  useEffect(() => {
    if (vue === 'livres') return;
    debouncedUpdateQueryParam.cancel();
    setIsSearchOpen(false);
    setSearchQuery('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vue]);

  const closeSearch = () => {
    setIsSearchOpen(false);
    if (searchQuery) {
      setSearchQuery('');
      debouncedUpdateQueryParam('');
    }
  };

  const windowButtonVisible = appService?.hasWindowBar && !isTrafficLightVisible;
  const currentBooksCount = currentBookshelf.reduce(
    (acc, item) => acc + ('books' in item ? item.books.length : 1),
    0,
  );

  if (!insets) return null;

  const isMobile = appService?.isMobile || window.innerWidth <= 640;
  const livres = vue === 'livres';
  const filtre = ensureLibraryFilter(searchParams?.get('filter')) !== 'all';

  return (
    <div
      ref={headerRef}
      className={clsx('titlebar z-10 flex w-full flex-col', isTrafficLightVisible && 'pl-16')}
      style={{
        marginTop: appService?.hasSafeAreaInset
          ? `max(${insets.top}px, ${systemUIVisible ? statusBarHeight : 0}px)`
          : '0px',
      }}
    >
      <div
        className={clsx(
          'flex h-[64px] w-full items-center justify-between gap-2 pe-3 ps-5 min-[700px]:ps-10 [@media(max-height:460px)]:h-[46px]',
          windowButtonVisible ? 'sm:pe-4' : 'min-[700px]:pe-8',
        )}
      >
        <h1
          className={clsx(
            'font-display text-base-content whitespace-nowrap font-extrabold tracking-[-0.03em]',
            livres ? 'text-[26px] min-[345px]:text-[28px]' : 'text-[22px]',
          )}
        >
          {livres ? 'Mes livres' : APP_DISPLAY_NAME}
        </h1>
        {isSelectMode ? (
          <button
            onClick={isSelectAll ? onDeselectAll : onSelectAll}
            className='exclude-title-bar-mousedown bg-base-100 text-base-content h-11 shrink-0 rounded-full px-5 text-sm font-semibold'
            aria-label={isSelectAll ? _('Deselect') : _('Select All')}
          >
            {isSelectAll ? _('Deselect') : _('Select All')}
          </button>
        ) : (
          <div className='exclude-title-bar-mousedown flex shrink-0 items-center'>
            {livres && (
              <button
                type='button'
                aria-label={_('Search')}
                aria-expanded={isSearchOpen}
                onClick={() => (isSearchOpen ? closeSearch() : setIsSearchOpen(true))}
                className={ROUND_BUTTON}
              >
                <IconSearch aria-hidden='true' className='h-6 w-6' />
              </button>
            )}
            {livres && !isMobile && (
              <button
                type='button'
                onClick={onToggleSelectMode}
                aria-label={_('Select Books')}
                title={_('Select Books')}
                className={ROUND_BUTTON}
              >
                <IconSelect aria-hidden='true' className='h-6 w-6' />
              </button>
            )}
            {livres ? (
              <>
                <Dropdown
                  label={_('View Menu')}
                  className='dropdown-bottom dropdown-end'
                  buttonClassName={ROUND_BUTTON}
                  toggleButton={
                    <span className='relative'>
                      <IconSort role='none' className='h-6 w-6' />
                      {filtre && (
                        <span className='absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-[#e8c06a]' />
                      )}
                    </span>
                  }
                >
                  <ViewMenu />
                </Dropdown>
                <Dropdown
                  label={_('Import Books')}
                  className='dropdown-bottom dropdown-end'
                  buttonClassName={ROUND_BUTTON}
                  toggleButton={<IconPlus role='none' className='h-6 w-6' />}
                >
                  <ImportMenu
                    onImportBooksFromFiles={onImportBooksFromFiles}
                    onImportBooksFromDirectory={onImportBooksFromDirectory}
                    onImportBookFromUrl={onImportBookFromUrl}
                    onOpenCatalogManager={onOpenCatalogManager}
                  />
                </Dropdown>
              </>
            ) : (
              <>
                <BoutonAnnonces className={ROUND_BUTTON} />
                <Dropdown
                  label={_('Settings Menu')}
                  className='dropdown-bottom dropdown-end'
                  buttonClassName={ROUND_BUTTON}
                  toggleButton={<IconMenu role='none' className='h-6 w-6' />}
                >
                  <SettingsMenu onPullLibrary={onPullLibrary} />
                </Dropdown>
              </>
            )}
            {appService?.hasWindowBar && (
              <WindowButtons
                headerRef={headerRef}
                showMinimize={windowButtonVisible}
                showMaximize={windowButtonVisible}
                showClose={windowButtonVisible}
              />
            )}
          </div>
        )}
        {isSelectMode && !isMobile && (
          <button
            type='button'
            onClick={onToggleSelectMode}
            aria-label={_('Select Books')}
            className={clsx(ROUND_BUTTON, 'exclude-title-bar-mousedown shrink-0')}
          >
            <IconSelected aria-hidden='true' className='h-5 w-5' />
          </button>
        )}
      </div>
      {isSearchOpen && (
        <div className='exclude-title-bar-mousedown relative mx-4 mb-1 flex items-center'>
          <IconSearch
            aria-hidden='true'
            className='text-neutral-content pointer-events-none absolute start-4 h-4 w-4'
          />
          <input
            type='text'
            autoFocus
            value={searchQuery}
            aria-label={_('Search Books...')}
            placeholder={
              currentBooksCount > 1
                ? _('Search in {{count}} Book(s)...', { count: currentBooksCount })
                : _('Search Books...')
            }
            onChange={handleSearchChange}
            spellCheck='false'
            className={clsx(
              'search-input bg-base-100 h-11 w-full truncate rounded-full border-0 pe-12 ps-11',
              'font-sans text-sm',
              'placeholder:text-neutral-content focus:outline-none focus:ring-0',
            )}
          />
          <button
            type='button'
            onClick={closeSearch}
            aria-label={_('Clear Search')}
            className='text-neutral-content absolute end-1 flex h-11 w-11 items-center justify-center rounded-full'
          >
            <IconClose aria-hidden='true' className='h-4 w-4' />
          </button>
        </div>
      )}
    </div>
  );
};

export default LibraryHeader;
