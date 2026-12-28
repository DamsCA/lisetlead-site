import clsx from 'clsx';
import React from 'react';
import { MdOutlineLightMode, MdOutlineDarkMode } from 'react-icons/md';
import { TbSunMoon } from 'react-icons/tb';
import { useTranslation } from '@/hooks/useTranslation';
import { useAtmosphereStore } from '@/store/atmosphereStore';
import { SettingLabel } from '../primitives';

interface ThemeModeSelectorProps {
  themeMode: 'auto' | 'light' | 'dark';
  onThemeModeChange: (mode: 'auto' | 'light' | 'dark') => void;
  'data-setting-id'?: string;
}

const ThemeModeSelector: React.FC<ThemeModeSelectorProps> = ({
  themeMode,
  onThemeModeChange,
  'data-setting-id': settingId,
}) => {
  const _ = useTranslation();
  const { spinDirection, shaking, toggle, toggleWithShake, deactivate } = useAtmosphereStore();

  const handleLightClick = () => {
    if (themeMode === 'light') {
      toggle();
    } else {
      deactivate();
      onThemeModeChange('light');
    }
  };

  const handleDarkClick = () => {
    if (themeMode === 'dark') {
      toggleWithShake();
    } else {
      deactivate();
      onThemeModeChange('dark');
    }
  };

  const handleAutoClick = () => {
    deactivate();
    onThemeModeChange('auto');
  };

  const modes = [
    { mode: 'light', label: _('Light'), onClick: handleLightClick, Icon: MdOutlineLightMode },
    { mode: 'dark', label: _('Dark'), onClick: handleDarkClick, Icon: MdOutlineDarkMode },
    { mode: 'auto', label: _('Auto'), onClick: handleAutoClick, Icon: TbSunMoon },
  ];
  const motion: Record<string, string> = {
    light:
      spinDirection === 'cw'
        ? 'animate-spin-cw'
        : spinDirection === 'ccw'
          ? 'animate-spin-ccw'
          : '',
    dark: shaking ? 'animate-shake' : '',
  };

  return (
    <div className='flex flex-col gap-2.5 py-3.5 pe-4' data-setting-id={settingId}>
      <SettingLabel>{_('Theme Mode')}</SettingLabel>
      <div role='group' aria-label={_('Theme Mode')} className='grid grid-cols-3 gap-2'>
        {modes.map(({ mode, label, onClick, Icon }) => (
          <button
            key={mode}
            type='button'
            aria-pressed={themeMode === mode}
            onClick={onClick}
            className={clsx(
              'flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl text-[0.8125rem] leading-tight transition-colors',
              themeMode === mode
                ? 'eink:bg-base-content eink:text-base-100 bg-[#e8c06a] font-semibold text-[#101728]'
                : 'bg-base-content/[0.07] eink:border eink:border-base-content',
            )}
          >
            <span className={motion[mode]}>
              <Icon aria-hidden='true' className='h-5 w-5' />
            </span>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
};

export default ThemeModeSelector;
