import clsx from 'clsx';
import { IconSun } from '@/components/icons/lisetlead';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useDeviceControlStore } from '@/store/deviceStore';
import { saveSysSettings } from '@/helpers/settings';
import { Palette, themes } from '@/styles/themes';
import { debounce } from '@/utils/debounce';
import { Adjuster } from './Adjuster';
import { DockPanel } from './DockPanel';

const _ = (key: string) => key;

/** The four ways to read: day, warm paper, night, and true black for OLED. */
const READING_THEMES = [
  { id: 'light', label: _('Light'), color: 'default', dark: false },
  { id: 'sepia', label: _('Sepia'), color: 'sepia', dark: false },
  { id: 'dark', label: _('Dark'), color: 'default', dark: true },
  { id: 'black', label: _('Black'), color: 'black', dark: true },
] as const;

const getPalette = (color: string, dark: boolean): Palette => {
  const theme = themes.find((t) => t.name === color) || themes[0]!;
  return dark ? theme.colors.dark : theme.colors.light;
};

const SCREEN_BRIGHTNESS_LIMITS = {
  MIN: 0,
  MAX: 100,
  DEFAULT: 50,
} as const;

interface ColorPanelProps {
  actionTab: string;
  bottomOffset: string;
  forceMobileLayout: boolean;
}

export const ColorPanel: React.FC<ColorPanelProps> = ({
  actionTab,
  bottomOffset,
  forceMobileLayout,
}) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { settings } = useSettingsStore();
  const { getScreenBrightness, setScreenBrightness } = useDeviceControlStore();
  const { themeMode, themeColor, isDarkMode, setThemeMode, setThemeColor } = useThemeStore();

  const [screenBrightnessValue, setScreenBrightnessValue] = useState(
    settings.screenBrightness >= 0 ? settings.screenBrightness : SCREEN_BRIGHTNESS_LIMITS.DEFAULT,
  );

  useEffect(() => {
    if (!appService?.isMobileApp) return;
    if (actionTab !== 'color') return;

    getScreenBrightness().then((brightness) => {
      if (brightness >= 0.0 && brightness <= 1.0) {
        const screenBrightness = Math.round(brightness * 100);
        setScreenBrightnessValue(screenBrightness);
      }
    });
  }, [actionTab, appService, getScreenBrightness]);

  const debouncedSetScreenBrightness = useMemo(
    () =>
      debounce(async (value: number) => {
        saveSysSettings(envConfig, 'screenBrightness', value);
        saveSysSettings(envConfig, 'autoScreenBrightness', false);
        await setScreenBrightness(value / 100);
      }, 100),
    [envConfig, setScreenBrightness],
  );

  const handleScreenBrightnessChange = useCallback(
    async (value: number) => {
      if (!appService?.isMobileApp) return;

      setScreenBrightnessValue(value);
      debouncedSetScreenBrightness(value);
    },
    [appService, debouncedSetScreenBrightness],
  );

  // A theme is a colour and a side, light or dark: picking one pins both, so the
  // page stays as chosen whatever the phone does ("Follow the phone" undoes it).
  const pickTheme = (color: string, dark: boolean) => {
    setThemeColor(color);
    setThemeMode(dark ? 'dark' : 'light');
  };
  const otherThemes = themes.filter(
    ({ name }) => !READING_THEMES.some((theme) => theme.color === name),
  );

  return (
    <DockPanel
      open={actionTab === 'color'}
      label={_('Theme')}
      bottomOffset={bottomOffset}
      forceMobileLayout={forceMobileLayout}
    >
      {appService?.hasScreenBrightness && (
        <Adjuster
          label={_('Screen Brightness')}
          value={screenBrightnessValue}
          min={SCREEN_BRIGHTNESS_LIMITS.MIN}
          max={SCREEN_BRIGHTNESS_LIMITS.MAX}
          step={1}
          format={(value) => `${value} %`}
          onChange={handleScreenBrightnessChange}
          less={<IconSun size={16} />}
          more={<IconSun size={22} />}
          // The eye tells dim lights apart better: more of the line is for them.
          toPlace={(value) => Math.sqrt(value / SCREEN_BRIGHTNESS_LIMITS.MAX)}
          fromPlace={(place) => place ** 2 * SCREEN_BRIGHTNESS_LIMITS.MAX}
        />
      )}

      <div className='flex w-full flex-col gap-4'>
        <div role='radiogroup' aria-label={_('Theme')} className='grid grid-cols-4 gap-2'>
          {READING_THEMES.map((theme) => {
            const palette = getPalette(theme.color, theme.dark);
            const selected = themeColor === theme.color && isDarkMode === theme.dark;
            return (
              <button
                key={theme.id}
                type='button'
                role='radio'
                aria-checked={selected}
                onClick={() => pickTheme(theme.color, theme.dark)}
                className={clsx(
                  'eink:border eink:border-base-content flex h-20 flex-col items-center justify-center gap-1.5 rounded-2xl transition-transform active:scale-95',
                  selected ? 'ring-[2.5px] ring-[#e8c06a]' : 'ring-base-content/15 ring-1',
                )}
                style={{ backgroundColor: palette['base-100'], color: palette['base-content'] }}
              >
                <span className='font-serif text-2xl leading-none'>Aa</span>
                <span
                  className='text-[11px] font-semibold'
                  style={{ color: palette['neutral-content'] }}
                >
                  {_(theme.label)}
                </span>
              </button>
            );
          })}
        </div>
        <div className='flex items-center justify-between gap-3 px-1'>
          <span className='text-[0.95rem] leading-snug'>
            {_('Follow the phone (light / dark)')}
          </span>
          <input
            type='checkbox'
            role='switch'
            aria-label={_('Follow the phone (light / dark)')}
            aria-checked={themeMode === 'auto'}
            className='toggle toggle-primary'
            checked={themeMode === 'auto'}
            onChange={(e) =>
              setThemeMode(e.target.checked ? 'auto' : isDarkMode ? 'dark' : 'light')
            }
          />
        </div>
        {otherThemes.length > 0 && (
          <div className='flex flex-col gap-2'>
            <span className='px-1 text-[0.95rem]'>{_('More Colors')}</span>
            <div
              className='-mx-5 flex gap-2 overflow-x-auto px-5 py-1'
              style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            >
              {otherThemes.map(({ name, label, colors }) => (
                <button
                  key={name}
                  type='button'
                  aria-pressed={themeColor === name}
                  onClick={() => setThemeColor(name)}
                  className={clsx(
                    'h-11 shrink-0 rounded-full px-4 text-xs font-semibold',
                    themeColor === name
                      ? 'ring-[2.5px] ring-[#e8c06a]'
                      : 'ring-base-content/15 ring-1',
                  )}
                  style={{
                    backgroundColor: isDarkMode
                      ? colors.dark['base-100']
                      : colors.light['base-100'],
                    color: isDarkMode ? colors.dark['base-content'] : colors.light['base-content'],
                  }}
                >
                  {_(label)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </DockPanel>
  );
};
