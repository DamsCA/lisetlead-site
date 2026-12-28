import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import { Position } from '@/utils/sel';
import { useAuth } from '@/context/AuthContext';
import { useEnv } from '@/context/EnvContext';
import { useSettingsStore } from '@/store/settingsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useTranslator } from '@/hooks/useTranslator';
import { TRANSLATOR_LANGS } from '@/services/constants';
import { ReadSettings } from '@/types/settings';
import {
  UseTranslatorOptions,
  getTranslatorDisplayLabel,
  getTranslators,
  isTranslatorAvailable,
  resolveTranslator,
} from '@/services/translators';
import { saveSysSettings } from '@/helpers/settings';
import { isSameLang } from '@/utils/lang';
import { getTargetLang } from '@/utils/misc';
import { SettingsSelect } from '@/components/settings/primitives';
import { Card } from '../parts';
import WordSheet from './WordSheet';

const notSupportedLangs = [''];

const generateTranslatorLangs = () => {
  return Object.fromEntries(
    Object.entries(TRANSLATOR_LANGS).filter(([code]) => !notSupportedLangs.includes(code)),
  );
};

const translatorLangs = generateTranslatorLangs();

/** Untouched, the setting said « EN »: every word of an English book came back
 * in English, under a menu that showed another language (until 28 Dec 2026). */
const UNTOUCHED = ['', 'EN'];

/**
 * The language a word is put into: the one the reader picked, else his own. A
 * reader whose phone speaks the book's language gets French (English for a
 * French book): the same word again would be no translation.
 */
export const wordTargetLang = (picked: string, bookLang?: string) => {
  if (!UNTOUCHED.includes(picked)) return picked;
  const own = getTargetLang();
  if (own in translatorLangs && !isSameLang(own, bookLang)) return own;
  return isSameLang(bookLang, 'fr') ? 'en' : 'fr';
};

interface TranslatorPopupProps {
  text: string;
  /** The book's language. */
  bookLang?: string;
  position: Position;
  trianglePosition: Position;
  popupWidth: number;
  popupHeight: number;
  onDismiss?: () => void;
}

interface TranslatorType {
  name: string;
  label: string;
  disabled: boolean;
}

const TranslatorPopup: React.FC<TranslatorPopupProps> = ({
  text,
  bookLang,
  position,
  trianglePosition,
  popupWidth,
  popupHeight,
  onDismiss,
}) => {
  const _ = useTranslation();
  const { token } = useAuth();
  const { envConfig } = useEnv();
  const { settings } = useSettingsStore();
  const [providers, setProviders] = useState<TranslatorType[]>([]);
  const [sourceLang, setSourceLang] = useState('AUTO');
  const [targetLang, setTargetLang] = useState(() =>
    wordTargetLang(settings.globalReadSettings.translateTargetLang, bookLang),
  );
  const [provider, setProvider] = useState(settings.globalReadSettings.translationProvider);
  const [translation, setTranslation] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { translate, translators } = useTranslator({
    provider,
    sourceLang,
    targetLang,
  } as UseTranslatorOptions);

  // Kept for the next word, and for the next time the app is opened.
  const remember = (choice: Partial<ReadSettings>) =>
    saveSysSettings(envConfig, 'globalReadSettings', {
      ...useSettingsStore.getState().settings.globalReadSettings,
      ...choice,
    });

  const handleSourceLangChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    setSourceLang(event.target.value);
  };

  const handleTargetLangChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    remember({ translateTargetLang: event.target.value });
    setTargetLang(event.target.value);
  };

  const handleProviderChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const requestedProvider = event.target.value;
    const availableTranslators = getTranslators().filter(
      (t) => !t.sameLanguage && isTranslatorAvailable(t, !!token),
    );
    const selectedTranslator =
      availableTranslators.find((t) => t.name === requestedProvider) || availableTranslators[0]!;
    if (selectedTranslator) {
      remember({ translationProvider: selectedTranslator.name });
      setProvider(selectedTranslator.name);
    }
  };

  useEffect(() => {
    const availableProviders = translators
      .filter((t) => !t.sameLanguage)
      .map((t) => ({
        name: t.name,
        label: getTranslatorDisplayLabel(t, !!token, _),
        disabled: !!t.disabled,
      }));
    setProviders(availableProviders);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [translators]);

  useEffect(() => {
    setLoading(true);
    const fetchTranslation = async () => {
      setError(null);
      setTranslation(null);

      try {
        const input = text.replaceAll('\n', '').trim();
        const result = await translate([input]);
        const translatedText = result[0];

        if (!translatedText) {
          throw new Error('No translation found');
        }

        setTranslation(translatedText);
      } catch (err) {
        console.error(err);
        if (!token) {
          setError(_('Unable to fetch the translation. Please log in first and try again.'));
        } else {
          setError(_('Unable to fetch the translation. Try again later.'));
        }
      } finally {
        setLoading(false);
      }
    };

    fetchTranslation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, token, sourceLang, targetLang, provider, translate]);

  const langOptions = Object.entries(translatorLangs)
    .sort((a, b) => a[1].localeCompare(b[1]))
    .map(([code, name]) => ({ value: code, label: name }));

  return (
    <WordSheet
      title={_('Translation')}
      sheetHeight={Math.max(420, Math.min(620, 380 + Math.ceil(text.length / 38) * 48))}
      position={position}
      trianglePosition={trianglePosition}
      popupWidth={popupWidth}
      popupHeight={popupHeight}
      onDismiss={onDismiss}
    >
      <div className='flex flex-col gap-3'>
        <section className='px-1'>
          <div className='flex min-h-9 items-center justify-between gap-3'>
            <h3 className='shrink-0 text-[13px] font-medium opacity-60'>{_('Original Text')}</h3>
            <SettingsSelect
              ariaLabel={_('Original Text')}
              value={sourceLang}
              onChange={handleSourceLangChange}
              options={[{ value: 'AUTO', label: _('Auto Detect') }, ...langOptions]}
            />
          </div>
          <p dir='auto' className='select-text text-[15px] leading-relaxed opacity-80'>
            {text}
          </p>
        </section>
        <Card className='!pt-2'>
          <div className='flex min-h-9 items-center justify-between gap-3'>
            <h3 className='shrink-0 text-[13px] font-medium opacity-60'>{_('Translated Text')}</h3>
            <SettingsSelect
              ariaLabel={_('Translated Text')}
              value={targetLang}
              onChange={handleTargetLangChange}
              options={langOptions}
            />
          </div>
          <div aria-live='polite' aria-busy={loading}>
            {loading ? (
              <div className='flex flex-col gap-2.5 py-1.5'>
                <span className='sr-only'>{_('Loading...')}</span>
                <span className='bg-base-content/10 h-4 w-full rounded-full motion-safe:animate-pulse' />
                <span className='bg-base-content/10 h-4 w-3/5 rounded-full motion-safe:animate-pulse' />
              </div>
            ) : (
              <p
                dir='auto'
                className={clsx(
                  'select-text leading-relaxed',
                  error ? 'text-[15px]' : 'text-lg font-medium',
                )}
              >
                {error || translation || _('No translation available.')}
              </p>
            )}
          </div>
        </Card>
        <div className='flex min-h-9 items-center justify-between gap-3 px-1'>
          <h3 className='shrink-0 text-[13px] font-medium opacity-60'>{_('Translated by')}</h3>
          <SettingsSelect
            ariaLabel={_('Translation Service')}
            // The one at work: a visitor's choice may need an account.
            value={resolveTranslator(provider, !!token)?.name ?? provider}
            onChange={handleProviderChange}
            options={providers.map(({ name: value, label, disabled }) => ({
              value,
              label,
              disabled,
            }))}
          />
        </div>
      </div>
    </WordSheet>
  );
};

export default TranslatorPopup;
