import clsx from 'clsx';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconCancel, IconSearch, IconTrash, IconViewOptions } from '@/components/icons/lisetlead';

import { md5 } from 'js-md5';
import { useEnv } from '@/context/EnvContext';
import { useSettingsStore } from '@/store/settingsStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSidebarStore } from '@/store/sidebarStore';
import { useTranslation } from '@/hooks/useTranslation';
import { BookSearchConfig, BookSearchMatch, BookSearchResult } from '@/types/book';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { debounce } from '@/utils/debounce';
import { isCJKStr } from '@/utils/lang';
import { createRejectFilter } from '@/utils/node';
import Dropdown from '@/components/Dropdown';
import SearchOptions from './SearchOptions';

const MINIMUM_SEARCH_TERM_LENGTH_DEFAULT = 2;
const MINIMUM_SEARCH_TERM_LENGTH_CJK = 1;
const SEARCH_HISTORY_KEY = 'search-history';
const SEARCH_CACHE_DIR = 'search';
const MAX_SEARCH_HISTORY = 10;

interface SearchBarProps {
  isVisible: boolean;
  bookKey: string;
  onHideSearchBar: () => void;
}

const SearchBar: React.FC<SearchBarProps> = ({ isVisible, bookKey, onHideSearchBar }) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { settings } = useSettingsStore();
  const { getBookData } = useBookDataStore();
  const { getConfig, setConfig, saveConfig } = useBookDataStore();
  const { getView, getProgress, getViewSettings } = useReaderStore();
  const { setSearchTerm, setSearchResults, setSearchProgress, setSearchError } = useSidebarStore();
  const { getSearchNavState, getSearchStatus, setSearchStatus } = useSidebarStore();
  const viewSettings = getViewSettings(bookKey);
  const searchNavState = getSearchNavState(bookKey);

  const { searchTerm, searchError } = searchNavState;
  const queuedSearchTerm = useRef('');
  const inputRef = useRef<HTMLInputElement>(null);
  const inputFocusedRef = useRef(false);

  const bookHash = useMemo(() => bookKey.split('-')[0]!, [bookKey]);
  const historyStorageKey = useMemo(() => `${SEARCH_HISTORY_KEY}-${bookHash}`, [bookHash]);

  const [searchHistory, setSearchHistory] = useState<string[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(historyStorageKey);
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });

  useEffect(() => {
    const saved = localStorage.getItem(historyStorageKey);
    setSearchHistory(saved ? JSON.parse(saved) : []);
  }, [historyStorageKey]);

  const addToHistory = useCallback(
    (term: string) => {
      const filtered = searchHistory.filter((t) => t !== term);
      const updated = [term, ...filtered].slice(0, MAX_SEARCH_HISTORY);
      localStorage.setItem(historyStorageKey, JSON.stringify(updated));
      setSearchHistory(updated);
    },
    [historyStorageKey, searchHistory],
  );

  const handleHistoryClick = (term: string) => {
    setSearchTerm(bookKey, term);
    handleSearchTermChange(term);
  };

  const handleClearInput = () => {
    setSearchTerm(bookKey, '');
    resetSearch();
    inputRef.current?.focus();
  };

  const handleClearHistory = async () => {
    setSearchHistory([]);
    localStorage.removeItem(historyStorageKey);
    await clearSearchCache();
  };

  const getSearchCacheKey = useCallback((term: string, config: BookSearchConfig) => {
    const configStr = JSON.stringify({
      scope: config.scope,
      mode: config.mode,
      matchCase: config.matchCase,
      matchDiacritics: config.matchDiacritics,
      nearbyWords: config.nearbyWords,
    });
    return md5(`${term}-${configStr}`);
  }, []);

  const getSearchCache = useCallback(
    async (
      term: string,
      config: BookSearchConfig,
    ): Promise<BookSearchResult[] | BookSearchMatch[] | null> => {
      const cacheKey = getSearchCacheKey(term, config);
      const cachePath = `${SEARCH_CACHE_DIR}/${bookHash}/${cacheKey}.json`;
      try {
        if (await appService?.exists(cachePath, 'Cache')) {
          const content = await appService?.readFile(cachePath, 'Cache', 'text');
          if (content) return JSON.parse(content as string);
        }
      } catch (error) {
        console.error('Failed to read search cache:', error);
      }
      return null;
    },
    [bookHash, appService, getSearchCacheKey],
  );

  const saveSearchCache = useCallback(
    async (
      term: string,
      config: BookSearchConfig,
      results: BookSearchResult[] | BookSearchMatch[],
    ) => {
      const cacheKey = getSearchCacheKey(term, config);
      const cacheDir = `${SEARCH_CACHE_DIR}/${bookHash}`;
      const cachePath = `${cacheDir}/${cacheKey}.json`;
      try {
        if (!(await appService?.exists(cacheDir, 'Cache'))) {
          await appService?.createDir(cacheDir, 'Cache', true);
        }
        await appService?.writeFile(cachePath, 'Cache', JSON.stringify(results));
      } catch (error) {
        console.error('Failed to save search cache:', error);
      }
    },
    [bookHash, appService, getSearchCacheKey],
  );

  const clearSearchCache = useCallback(async () => {
    const cacheDir = `${SEARCH_CACHE_DIR}/${bookHash}`;
    try {
      if (await appService?.exists(cacheDir, 'Cache')) {
        await appService?.deleteDir(cacheDir, 'Cache', true);
      }
    } catch (error) {
      console.error('Failed to clear search cache:', error);
    }
  }, [bookHash, appService]);

  const view = getView(bookKey)!;
  const config = getConfig(bookKey)!;
  const bookData = getBookData(bookKey)!;
  const progress = getProgress(bookKey)!;
  const primaryLang = bookData.book?.primaryLanguage || 'en';
  const searchMode = (config.searchConfig as BookSearchConfig).mode;

  const iconSize16 = useResponsiveSize(16);

  useEffect(() => {
    handleSearchTermChange(searchTerm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey, searchTerm]);

  useEffect(() => {
    if (isVisible && inputRef.current) {
      inputRef.current.onblur = () => {
        inputFocusedRef.current = false;
      };
      inputRef.current.onfocus = () => {
        inputFocusedRef.current = true;
      };
      if (!appService?.isMobile) {
        inputRef.current.focus();
      }
    }
    if (isVisible && searchTerm) {
      handleSearchTermChange(searchTerm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appService, isVisible]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inputRef.current && inputFocusedRef.current) {
          inputRef.current.blur();
        } else {
          onHideSearchBar();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [onHideSearchBar]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(bookKey, value);
    handleSearchTermChange(value);
  };

  const handleSearchConfigChange = (searchConfig: BookSearchConfig) => {
    setConfig(bookKey, { searchConfig: { ...searchConfig } });
    // setConfig is synchronous, so getConfig now returns the merged config to persist.
    saveConfig(envConfig, bookKey, getConfig(bookKey)!, settings);
    handleSearchTermChange(searchTerm);
  };

  const exceedMinSearchTermLength = (searchTerm: string) => {
    // Regex patterns can be a single character (e.g. \d), so bypass the gate.
    if (searchMode === 'regex') return searchTerm.length >= 1;
    const minLength = isCJKStr(searchTerm)
      ? MINIMUM_SEARCH_TERM_LENGTH_CJK
      : MINIMUM_SEARCH_TERM_LENGTH_DEFAULT;

    return searchTerm.length >= minLength;
  };

  const handleSearch = useCallback(
    async (term: string) => {
      console.log('searching for:', term);

      // Read the latest config from the store, not the render closure: an option
      // change (e.g. "within N words") calls setConfig then triggers this search
      // synchronously, before this callback is recreated — so the closure's
      // `config` is stale by one change. getConfig reflects the just-set value.
      const searchConfig = getConfig(bookKey)!.searchConfig as BookSearchConfig;
      const cachedResults = await getSearchCache(term, searchConfig);
      if (cachedResults) {
        setSearchResults(bookKey, cachedResults);
        setSearchProgress(bookKey, 1);
        if (cachedResults.length > 0) {
          addToHistory(term);
        }
      }

      // Reset progress at start of search
      setSearchProgress(bookKey, 0);
      setSearchStatus(bookKey, 'searching');
      setSearchError(bookKey, null);

      const { section } = progress;
      const index = searchConfig.scope === 'section' ? section.current : undefined;
      const generator = await view.search({
        ...searchConfig,
        index,
        query: term,
        acceptNode: createRejectFilter({
          tags: primaryLang.startsWith('ja') ? ['rt'] : [],
          // Word Lens gloss text (<rt cfi-inert>) is injected, non-book content.
          attributes: ['cfi-inert'],
        }),
        results: cachedResults,
      });
      const results: BookSearchResult[] = [];
      let lastProgressLogTime = 0;

      const processResults = async () => {
        try {
          for await (const result of generator) {
            if (getSearchStatus(bookKey) === 'terminated') {
              console.log('search terminated');
              return;
            }
            if (typeof result === 'string') {
              if (result === 'done') {
                setSearchStatus(bookKey, 'completed');
                setSearchResults(bookKey, [...results]);
                setSearchProgress(bookKey, 1);
                if (results.length > 0) {
                  addToHistory(term);
                  await saveSearchCache(term, searchConfig, results);
                }
                console.log('search done');
              }
            } else {
              if (result.progress) {
                setSearchProgress(bookKey, result.progress);
                const now = Date.now();
                if (now - lastProgressLogTime >= 1000) {
                  console.log('search progress:', result.progress);
                  lastProgressLogTime = now;
                }
                if (queuedSearchTerm.current !== term) {
                  console.log('search term changed, resetting search');
                  resetSearch();
                  return;
                }
              } else {
                results.push(result);
                setSearchResults(bookKey, [...results]);
              }
            }

            await new Promise((resolve) => setTimeout(resolve, 0));
          }
        } catch (err) {
          const code = (err as { code?: string }).code;
          const message =
            code === 'INVALID_REGEX'
              ? _('Invalid regular expression')
              : code === 'NEARBY_NEEDS_TWO_WORDS'
                ? _('Enter at least two words')
                : _('Search failed');
          if (!code) console.error('search failed:', err);
          setSearchError(bookKey, message);
          setSearchResults(bookKey, []);
          setSearchStatus(bookKey, 'completed');
          setSearchProgress(bookKey, 1);
        }
      };

      processResults();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      progress,
      bookKey,
      getConfig,
      setSearchResults,
      setSearchProgress,
      setSearchError,
      addToHistory,
      getSearchCache,
      saveSearchCache,
    ],
  );

  const resetSearch = useCallback(() => {
    // Nothing was looked for: null, and not an empty list, which reads « No results
    // found » under a field still empty (28 Dec 2026).
    setSearchResults(bookKey, null);
    view?.clearSearch();
  }, [bookKey, view, setSearchResults]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const handleSearchTermChange = useCallback(
    debounce((term: string) => {
      queuedSearchTerm.current = term;
      if (exceedMinSearchTermLength(term)) {
        handleSearch(term);
      } else {
        resetSearch();
      }
    }, 500),
    [handleSearch, resetSearch],
  );

  return (
    <div className='flex flex-col gap-3 px-4 pb-3 pt-1'>
      <div className='bg-base-content/[0.06] eink:border eink:border-base-content flex h-11 items-center gap-2 rounded-full pe-1 ps-4'>
        <IconSearch size={iconSize16} className='shrink-0 opacity-50' />

        <input
          ref={inputRef}
          type='text'
          value={searchTerm}
          spellCheck={false}
          onChange={handleInputChange}
          placeholder={
            searchMode === 'regex'
              ? _('Search with regex')
              : searchMode === 'nearby-words'
                ? _('Words to find near each other')
                : _('Search...')
          }
          className='search-input h-full min-w-0 flex-1 bg-transparent font-sans text-base focus:outline-none sm:text-sm'
        />

        {searchTerm && (
          <button
            onClick={handleClearInput}
            className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full'
            aria-label={_('Clear search')}
          >
            <IconCancel size={iconSize16} className='opacity-60' />
          </button>
        )}

        <Dropdown
          label={_('Search Options')}
          containerClassName='shrink-0'
          className={clsx(
            window.innerWidth < 640 ? 'dropdown-end' : 'dropdown-center',
            'dropdown-bottom',
          )}
          menuClassName={clsx('no-triangle mt-1', window.innerWidth < 640 ? '' : '!relative')}
          buttonClassName='btn btn-ghost btn-circle h-9 min-h-9 w-9 p-0'
          toggleButton={<IconViewOptions size={iconSize16} className='opacity-60' />}
        >
          <SearchOptions
            isEink={!!viewSettings?.isEink}
            searchConfig={config.searchConfig as BookSearchConfig}
            onSearchConfigChanged={handleSearchConfigChange}
          />
        </Dropdown>
      </div>

      {searchError && <div className='text-error px-1 text-sm'>{searchError}</div>}

      {searchHistory.length > 0 && !searchTerm && (
        <div className='flex items-center'>
          <div
            className='scrollbar-hidden -ms-4 flex min-w-0 flex-1 gap-2 overflow-x-auto px-4'
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
          >
            {searchHistory.map((term, index) => (
              <button
                key={index}
                onClick={() => handleHistoryClick(term)}
                className='bg-base-content/[0.06] eink:border eink:border-base-content h-9 max-w-[60%] flex-shrink-0 whitespace-nowrap rounded-full px-3.5 text-sm'
              >
                <p className='truncate'>{term}</p>
              </button>
            ))}
          </div>
          <button
            onClick={handleClearHistory}
            className='-me-[9px] flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full p-0'
            title={_('Clear search history')}
            aria-label={_('Clear search history')}
          >
            <IconTrash size={iconSize16} className='opacity-60' />
          </button>
        </div>
      )}
    </div>
  );
};

export default SearchBar;
