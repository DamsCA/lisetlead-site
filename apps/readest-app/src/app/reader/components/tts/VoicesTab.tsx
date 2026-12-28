import React, { useState } from 'react';
import {
  IconCheck,
  IconCollapse,
  IconExpand,
  IconVolumeDown,
  IconVolumeUp,
} from '@/components/icons/lisetlead';
import { TTSVoicesGroup } from '@/services/tts';
import { TTSUtils } from '@/services/tts/TTSUtils';
import { useTranslation } from '@/hooks/useTranslation';
import { languageLabel, voicesForLang } from '@/utils/voiceMenu';
import { Card } from '../parts';

interface VoicesTabProps {
  /** The languages read aloud, the book's first. */
  langs: string[];
  voiceGroups: TTSVoicesGroup[];
  selectedByLang: Record<string, string>;
  onSelect: (lang: string, voiceId: string, voiceLang: string) => void;
  onSetVolume: (lang: string, volume: number) => void;
}

/** One voice and one volume per language read. */
const VoicesTab: React.FC<VoicesTabProps> = ({
  langs,
  voiceGroups,
  selectedByLang,
  onSelect,
  onSetVolume,
}) => {
  const _ = useTranslation();
  const [openLang, setOpenLang] = useState<string | null>(langs.length === 1 ? langs[0]! : null);
  const [allEngines, setAllEngines] = useState<Record<string, boolean>>({});
  const [volumes, setVolumes] = useState<Record<string, number>>(() =>
    Object.fromEntries(langs.map((l) => [l, TTSUtils.getLangVolume(l)])),
  );

  const applyVolume = (lang: string, value: number) => {
    setVolumes((prev) => ({ ...prev, [lang]: value }));
    onSetVolume(lang, value);
  };

  return (
    <Card>
      <div className='flex flex-col'>
        {langs.map((lang) => {
          const engines = voicesForLang(voiceGroups, lang);
          const selected = selectedByLang[lang];
          const selectedName =
            engines.flatMap((e) => e.voices).find((v) => v.id === selected)?.name ?? '';
          const open = openLang === lang;
          const shown = allEngines[lang] ? engines : engines.slice(0, 1);
          const hidden = engines.slice(1).reduce((n, e) => n + e.voices.length, 0);
          const volume = volumes[lang] ?? 1;
          return (
            <div
              key={lang}
              className='border-base-content/[0.07] border-t py-3 first:border-t-0 first:pt-0 last:pb-0'
            >
              <button
                type='button'
                aria-expanded={open}
                onClick={() => setOpenLang(open ? null : lang)}
                className='flex min-h-10 w-full items-center justify-between gap-3 text-start'
              >
                <span className='font-medium'>{languageLabel(lang)}</span>
                <span className='flex min-w-0 items-center gap-1 text-sm opacity-80'>
                  <span className='break-words text-end'>{selectedName}</span>
                  {open ? (
                    <IconCollapse size={20} className='shrink-0' />
                  ) : (
                    <IconExpand size={20} className='shrink-0' />
                  )}
                </span>
              </button>
              {open && (
                <div
                  role='radiogroup'
                  aria-label={languageLabel(lang)}
                  className='mb-2 flex flex-col'
                >
                  {shown.map((engine) => (
                    <React.Fragment key={engine.engine}>
                      {allEngines[lang] && engines.length > 1 && (
                        <div className='px-3 pt-2 text-xs opacity-60'>{engine.engine}</div>
                      )}
                      {engine.voices.map((voice) => (
                        <button
                          key={voice.id}
                          type='button'
                          role='radio'
                          aria-checked={voice.id === selected}
                          onClick={() => onSelect(lang, voice.id, voice.lang)}
                          className='hover:bg-base-content/[0.06] flex min-h-11 items-center justify-between gap-2 rounded-xl px-3 py-2 text-start'
                        >
                          <span className='break-words'>{voice.name}</span>
                          {voice.id === selected && (
                            <IconCheck size={20} className='shrink-0 text-[#c79a3c]' />
                          )}
                        </button>
                      ))}
                    </React.Fragment>
                  ))}
                  {hidden > 0 && !allEngines[lang] && (
                    <button
                      type='button'
                      onClick={() => setAllEngines((prev) => ({ ...prev, [lang]: true }))}
                      className='lel-accent-text min-h-11 px-3 py-2 text-start text-sm font-medium'
                    >
                      {_('More voices ({{count}})', { count: hidden })}
                    </button>
                  )}
                  {engines.length === 0 && (
                    <div className='px-3 py-2 text-sm opacity-60'>
                      {_('No voice for this language')}
                    </div>
                  )}
                </div>
              )}
              <div className='flex h-10 items-center gap-2'>
                <IconVolumeDown size={20} className='shrink-0 opacity-60' />
                <input
                  type='range'
                  className='range range-xs flex-1'
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(volume * 100)}
                  aria-label={_('Volume of {{lang}}', { lang: languageLabel(lang) })}
                  onChange={(e) => applyVolume(lang, Number(e.target.value) / 100)}
                />
                <IconVolumeUp size={20} className='shrink-0 opacity-60' />
                <span className='w-12 whitespace-nowrap text-end text-xs tabular-nums opacity-70'>
                  {Math.round(volume * 100)} %
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};

export default VoicesTab;
