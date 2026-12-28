import clsx from 'clsx';
import React from 'react';
import { IconCheck } from '@/components/icons/lisetlead';
import { BookSearchConfig, SearchMode } from '@/types/book';
import { useTranslation } from '@/hooks/useTranslation';
import { DEFAULT_NEARBY_WORDS, modeToWholeWords } from '@/utils/searchConfig';

interface SearchOptionsProps {
  isEink: boolean;
  searchConfig: BookSearchConfig;
  menuClassName?: string;
  onSearchConfigChanged: (searchConfig: BookSearchConfig) => void;
  setIsDropdownOpen?: (isOpen: boolean) => void;
}

interface OptionProps {
  label: string;
  isActive: boolean;
  onClick: () => void;
  disabled?: boolean;
  caption?: string;
}

const Option: React.FC<OptionProps> = ({ label, isActive, onClick, disabled, caption }) => (
  <button
    disabled={disabled}
    className={clsx(
      'flex min-h-10 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-start text-[0.95rem] leading-snug',
      isActive && 'font-semibold',
      disabled && 'cursor-not-allowed opacity-40',
    )}
    aria-pressed={isActive}
    onClick={disabled ? undefined : onClick}
  >
    <span className='min-w-0 flex-1'>{label}</span>
    {caption && <span className='shrink-0 text-xs opacity-60'>{caption}</span>}
    {isActive && <IconCheck size={16} aria-hidden='true' className='lel-accent-text shrink-0' />}
  </button>
);

const NEARBY_WORDS_PRESETS = [5, 10, 20, 50];

const SearchOptions: React.FC<SearchOptionsProps> = ({
  isEink,
  searchConfig,
  menuClassName,
  onSearchConfigChanged,
  setIsDropdownOpen,
}) => {
  const _ = useTranslation();
  const updateConfig = (key: keyof BookSearchConfig, value: boolean | string | number) => {
    onSearchConfigChanged({ ...searchConfig, [key]: value });
    setIsDropdownOpen?.(false);
  };
  const setMode = (mode: SearchMode) => {
    onSearchConfigChanged({ ...searchConfig, mode, matchWholeWords: modeToWholeWords(mode) });
    setIsDropdownOpen?.(false);
  };

  const mode = searchConfig.mode;
  // regex matches raw text, so the diacritics modifier has no effect there.
  const diacriticsDisabled = mode === 'regex';

  return (
    <div
      className={clsx(
        'search-options dropdown-content border-base-200 z-20 w-64 border shadow-2xl',
        isEink ? 'bordercolor-content border-base-content !bg-base-100 border' : '',
        menuClassName,
      )}
    >
      <Option
        label={_('Book')}
        isActive={searchConfig.scope === 'book'}
        onClick={() => updateConfig('scope', 'book')}
      />
      <Option
        label={_('Chapter')}
        isActive={searchConfig.scope === 'section'}
        onClick={() => updateConfig('scope', 'section')}
      />
      <hr aria-hidden='true' className='border-base-content/10 mx-3 my-1' />
      <Option
        label={_('Contains')}
        isActive={mode === 'contains'}
        onClick={() => setMode('contains')}
      />
      <Option
        label={_('Whole Words')}
        isActive={mode === 'whole-words'}
        onClick={() => setMode('whole-words')}
      />
      <Option
        label={_('Regular Expression')}
        isActive={mode === 'regex'}
        onClick={() => setMode('regex')}
      />
      <Option
        label={_('Nearby Words')}
        isActive={mode === 'nearby-words'}
        onClick={() => setMode('nearby-words')}
      />
      {mode === 'nearby-words' && (
        <div className='px-3 py-1.5'>
          <div className='mb-1.5 text-xs opacity-75'>{_('Within N words')}</div>
          <div className='grid grid-cols-4 gap-1.5'>
            {NEARBY_WORDS_PRESETS.map((n) => (
              <button
                key={n}
                className={clsx(
                  'h-9 rounded-full text-sm tabular-nums',
                  (searchConfig.nearbyWords ?? DEFAULT_NEARBY_WORDS) === n
                    ? 'eink:!bg-base-content eink:!text-base-100 !bg-[#e8c06a] font-semibold !text-[#101728]'
                    : 'bg-base-content/[0.07]',
                )}
                onClick={() => updateConfig('nearbyWords', n)}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      <hr aria-hidden='true' className='border-base-content/10 mx-3 my-1' />
      <Option
        label={_('Match Case')}
        isActive={searchConfig.matchCase}
        onClick={() => updateConfig('matchCase', !searchConfig.matchCase)}
      />
      <Option
        label={_('Match Diacritics')}
        isActive={searchConfig.matchDiacritics && !diacriticsDisabled}
        disabled={diacriticsDisabled}
        caption={diacriticsDisabled ? _('Not for regex') : undefined}
        onClick={() => updateConfig('matchDiacritics', !searchConfig.matchDiacritics)}
      />
    </div>
  );
};

export default SearchOptions;
