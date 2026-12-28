import clsx from 'clsx';
import React, { useRef, useState } from 'react';
import { RiListSettingsLine } from 'react-icons/ri';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useAutoFocus } from '@/hooks/useAutoFocus';
import { CreateProofreadRuleOptions, useProofreadStore } from '@/store/proofreadStore';
import { ProofreadScope } from '@/types/book';
import { eventDispatcher } from '@/utils/event';
import { Position, TextSelection } from '@/utils/sel';
import { isPunctuationOnly, isWholeWord } from '@/utils/word';
import { SettingsSelect } from '@/components/settings/primitives';
import { Card, RoundButton } from '../parts';
import WordSheet from './WordSheet';

// Text injected by the translator (useTextTranslation) rather than the book's own.
const isInTranslation = (range?: Range): boolean => {
  const node = range?.commonAncestorContainer;
  const el = node?.nodeType === Node.ELEMENT_NODE ? (node as Element) : node?.parentElement;
  return !!el?.closest('.translation-target');
};

/** These labels also stand before a value (ProofreadRules): here, no colon. */
const bare = (label: string) => label.replace(/\s*:$/, '');

interface ProofreadPopupProps {
  bookKey: string;
  selection?: TextSelection;
  position: Position;
  trianglePosition: Position;
  popupWidth: number;
  popupHeight: number;
  onConfirm?: (options: CreateProofreadRuleOptions) => void;
  onDismiss: () => void;
  onManage?: () => void;
}

const ProofreadPopup: React.FC<ProofreadPopupProps> = ({
  bookKey,
  selection,
  position,
  trianglePosition,
  popupWidth,
  popupHeight,
  onConfirm,
  onDismiss,
  onManage,
}) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { getProgress, getView, recreateViewer } = useReaderStore();
  const { addRule } = useProofreadStore();
  const progress = getProgress(bookKey)!;

  const [replacementText, setReplacementText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(true);
  const [wholeWord, setWholeWord] = useState(!isPunctuationOnly(selection?.text || ''));
  const [isRegex, setIsRegex] = useState(false);
  // Correcting a translation: a "current selection" rule is anchored to a
  // position in the book's own text, which the translation is not part of, so
  // it vanished on the next render. Such corrections are book-wide rules,
  // applied to every translated paragraph (applyRulesToText).
  const inTranslation = isInTranslation(selection?.range);
  const [scope, setScope] = useState<ProofreadScope>(inTranslation ? 'book' : 'selection');
  const [onlyForTTS, setOnlyForTTS] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  useAutoFocus<HTMLInputElement>({ ref: inputRef });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setReplacementText(text);
  };

  const handleScopeChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setScope(event.target.value as ProofreadScope);
  };

  const handleApply = async () => {
    if (!selection) return;

    const range = selection?.range;

    if (range) {
      // A regex pattern defines its own boundaries, so the whole-word
      // validation (which inspects the literal selection) doesn't apply.
      const isValidWholeWord = isWholeWord(range, selection?.text || '');

      if (!isRegex && wholeWord && !isValidWholeWord) {
        eventDispatcher.dispatch('toast', {
          type: 'warning',
          message: _('Please select a whole word or uncheck the "Whole word" option.'),
          timeout: 5000,
        });
        return;
      }

      if (scope === 'selection') {
        range.deleteContents();
        const textNode = document.createTextNode(replacementText);
        range.insertNode(textNode);
      }

      const options: CreateProofreadRuleOptions = {
        scope,
        pattern: selection.text,
        replacement: replacementText.trim(),
        cfi: selection.cfi,
        sectionHref: progress?.sectionHref,
        isRegex,
        enabled: true,
        caseSensitive,
        wholeWord: isRegex ? false : wholeWord,
        onlyForTTS: scope !== 'selection' ? onlyForTTS : undefined,
      };
      onConfirm?.(options);

      await addRule(envConfig, bookKey, options);

      onDismiss();

      if (scope !== 'selection' && !onlyForTTS) {
        if (getView(bookKey)) {
          recreateViewer(envConfig, bookKey);
        }
      }
    }
  };

  const scopeOptions = [
    ...(inTranslation ? [] : [{ value: 'selection', label: _('Current selection') }]),
    { value: 'book', label: _('All occurrences in this book') },
    { value: 'library', label: _('All occurrences in your library') },
  ];

  const switches = [
    { label: _('Case sensitive:'), checked: caseSensitive, onChange: setCaseSensitive },
    {
      label: _('Whole word:'),
      checked: isRegex ? false : wholeWord,
      disabled: isRegex,
      onChange: setWholeWord,
    },
    {
      label: _('Only for TTS:'),
      checked: onlyForTTS,
      // TTS-only rules act on the book's own text; a translation is
      // spoken as displayed.
      disabled: scope === 'selection' || inTranslation,
      onChange: setOnlyForTTS,
    },
    { label: _('Regex:'), checked: isRegex, onChange: setIsRegex },
  ];

  return (
    <WordSheet
      title={_('Proofread')}
      action={
        onManage && (
          <RoundButton
            label={_('Proofread Replacement Rules')}
            onClick={onManage}
            className='hover:bg-base-content/[0.06] h-10 w-10'
          >
            <RiListSettingsLine size={20} />
          </RoundButton>
        )
      }
      sheetHeight={500}
      position={position}
      trianglePosition={trianglePosition}
      popupWidth={popupWidth}
      popupHeight={popupHeight}
      onDismiss={onDismiss}
    >
      <div className='flex flex-col gap-3'>
        <p className='flex items-baseline gap-1.5 px-1 text-[15px]'>
          <span className='shrink-0 opacity-60'>{_('Selected text:')}</span>
          <span className='line-clamp-2 min-w-0 select-text break-words font-medium'>
            &quot;{selection?.text || ''}&quot;
          </span>
        </p>
        <div className='flex items-center gap-2'>
          <label htmlFor='replacement-input' className='sr-only'>
            {_('Replace with:')}
          </label>
          <input
            ref={inputRef}
            id='replacement-input'
            type='text'
            value={replacementText}
            onChange={handleInputChange}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && replacementText) {
                handleApply();
              }
            }}
            placeholder={_('Enter text...')}
            className={clsx(
              'h-11 w-full min-w-0 flex-1 rounded-full px-4 text-base focus:outline-none',
              'bg-base-content/[0.06] placeholder:text-base-content/50 focus:ring-2 focus:ring-[#e8c06a]',
              'eink:border eink:border-base-content',
            )}
          />
          <button
            type='button'
            onClick={handleApply}
            disabled={!replacementText}
            className={clsx(
              'eink:bg-base-content eink:text-base-100 h-11 shrink-0 rounded-full px-4 text-[15px] font-semibold',
              'bg-[#e8c06a] text-[#101728] transition-transform active:scale-95 disabled:opacity-40',
            )}
          >
            {_('Apply')}
          </button>
        </div>
        <Card className='!px-3 !py-1'>
          <div className='flex min-h-12 items-center justify-between gap-3'>
            <span className='shrink-0 text-[15px]'>{bare(_('Scope:'))}</span>
            <SettingsSelect
              ariaLabel={_('Scope:')}
              value={scope}
              onChange={handleScopeChange}
              options={scopeOptions}
            />
          </div>
          {switches.map(({ label, checked, disabled, onChange }) => (
            <label
              key={label}
              className={clsx(
                'border-base-content/[0.07] flex min-h-12 items-center justify-between gap-3 border-t',
                disabled ? 'cursor-not-allowed opacity-45' : 'cursor-pointer',
              )}
            >
              <span className='text-[15px] leading-snug'>{bare(label)}</span>
              <input
                type='checkbox'
                className='toggle shrink-0'
                checked={checked}
                disabled={disabled}
                onChange={(e) => onChange(e.target.checked)}
              />
            </label>
          ))}
        </Card>
      </div>
    </WordSheet>
  );
};

export default ProofreadPopup;
