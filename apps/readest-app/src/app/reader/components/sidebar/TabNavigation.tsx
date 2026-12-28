import clsx from 'clsx';
import { IconBookmark, IconChat, IconContents, IconNotebook } from '@/components/icons/lisetlead';
import React from 'react';

import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useThemeStore } from '@/store/themeStore';
import { bottomInset } from '../barPlace';
import { DockTab } from '../footerbar/NavigationBar';

const TabNavigation: React.FC<{
  activeTab: string;
  onTabChange: (tab: string) => void;
}> = ({ activeTab, onTabChange }) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { settings } = useSettingsStore();
  const { safeAreaInsets } = useThemeStore();
  const aiEnabled = settings?.aiSettings?.enabled ?? false;

  const tabs = [
    { id: 'toc', label: _('Contents'), Icon: IconContents },
    { id: 'annotations', label: _('Notes'), Icon: IconNotebook },
    { id: 'bookmarks', label: _('Bookmarks'), Icon: IconBookmark },
    ...(aiEnabled ? [{ id: 'history', label: _('Chat'), Icon: IconChat }] : []),
  ];

  return (
    <div
      className={clsx(
        // The same dock as the page's own, at the same place, with its names.
        'bottom-tab lel-glass flex px-1.5 pt-1.5',
        'not-eink:mx-3 not-eink:mb-2 not-eink:w-auto not-eink:rounded-[1.75rem] eink:w-full',
        appService?.hasRoundedWindow && 'rounded-window-bottom-left',
      )}
      style={{
        paddingBottom: `${bottomInset(safeAreaInsets?.bottom || 0, appService?.isAndroidApp) + 10}px`,
      }}
      dir='ltr'
    >
      {tabs.map(({ id, label, Icon }) => (
        <DockTab
          key={id}
          label={label}
          icon={<Icon aria-hidden='true' className='h-5 w-5' />}
          active={activeTab === id}
          onClick={() => onTabChange(id)}
        />
      ))}
    </div>
  );
};

export default TabNavigation;
