import React, { useEffect, useRef, useState } from 'react';
import { IconCancel, IconSearch } from '@/components/icons/lisetlead';

import { useBookDataStore } from '@/store/bookDataStore';
import { useTranslation } from '@/hooks/useTranslation';
import { BookNote } from '@/types/book';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';

interface SearchBarProps {
  isVisible: boolean;
  bookKey: string;
  searchTerm: string;
  onSearchResultChange: (results: BookNote[] | null) => void;
}

const SearchBar: React.FC<SearchBarProps> = ({
  isVisible,
  bookKey,
  searchTerm: term,
  onSearchResultChange,
}) => {
  const _ = useTranslation();
  const { getConfig } = useBookDataStore();
  const [searchTerm, setSearchTerm] = useState(term);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const iconSize16 = useResponsiveSize(16);

  useEffect(() => {
    handleSearchTermChange(searchTerm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey]);

  useEffect(() => {
    setSearchTerm(term);
    handleSearchTermChange(term);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  useEffect(() => {
    if (isVisible && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isVisible]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && inputRef.current) {
        inputRef.current.blur();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (searchTimeout.current) {
        clearTimeout(searchTimeout.current);
      }
    };
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(value);

    if (searchTimeout.current) {
      clearTimeout(searchTimeout.current);
    }

    searchTimeout.current = setTimeout(() => {
      handleSearchTermChange(value);
    }, 300);
  };

  const handleClearSearch = () => {
    setSearchTerm('');
    handleSearchTermChange('');
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const filterNotes = (notes: BookNote[], query: string): BookNote[] => {
    if (!query.trim()) return [];

    const lowercaseQuery = query.toLowerCase();
    return notes.filter((note) => {
      const textMatch = note.text?.toLowerCase().includes(lowercaseQuery) || false;
      const noteMatch = note.note?.toLowerCase().includes(lowercaseQuery) || false;
      return textMatch || noteMatch;
    });
  };

  const handleSearchTermChange = (term: string) => {
    if (term.trim().length >= 1) {
      handleSearch(term);
    } else {
      resetSearch();
    }
  };

  const handleSearch = (term: string) => {
    const config = getConfig(bookKey);
    if (!config) {
      resetSearch();
      return;
    }

    const { booknotes: allNotes = [] } = config;
    const validNotes = allNotes.filter((note) => !note.deletedAt);

    const results = filterNotes(validNotes, term);
    onSearchResultChange(results);
  };

  const resetSearch = () => {
    onSearchResultChange(null);
  };

  return (
    <div className='px-4 pb-3 pt-1'>
      <div className='bg-base-content/[0.06] eink:border eink:border-base-content flex h-11 items-center gap-2 rounded-full pe-1 ps-4'>
        <IconSearch size={iconSize16} className='shrink-0 opacity-50' />

        <input
          ref={inputRef}
          type='text'
          value={searchTerm}
          spellCheck={false}
          onChange={handleInputChange}
          placeholder={_('Search notes and excerpts...')}
          className='search-input h-full min-w-0 flex-1 bg-transparent font-sans text-base focus:outline-none sm:text-sm'
        />

        {searchTerm && (
          <button
            onClick={handleClearSearch}
            className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full'
            aria-label={_('Clear search')}
          >
            <IconCancel size={iconSize16} className='opacity-60' />
          </button>
        )}
      </div>
    </div>
  );
};

export default SearchBar;
