import clsx from 'clsx';
import React from 'react';
import { IconAI, IconNotebook } from '@/components/icons/lisetlead';

import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { NotebookTab } from '@/store/notebookStore';
import { DockTab } from '../footerbar/NavigationBar';

interface NotebookTabNavigationProps {
  activeTab: NotebookTab;
  onTabChange: (tab: NotebookTab) => void;
}

const NotebookTabNavigation: React.FC<NotebookTabNavigationProps> = ({
  activeTab,
  onTabChange,
}) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { settings } = useSettingsStore();

  // Notes alone need no tabs (an empty band used to be drawn under them).
  if (!settings?.aiSettings?.enabled) return null;

  return (
    <div
      className={clsx(
        'bottom-tab lel-glass flex px-1.5 pb-2.5 pt-1.5',
        'not-eink:mx-3 not-eink:mb-2 not-eink:w-auto not-eink:rounded-[1.75rem] eink:w-full',
        appService?.hasRoundedWindow && 'rounded-window-bottom-right',
      )}
      dir='ltr'
    >
      <DockTab
        label={_('Notes')}
        icon={<IconNotebook aria-hidden='true' className='h-5 w-5' />}
        active={activeTab === 'notes'}
        onClick={() => onTabChange('notes')}
      />
      <DockTab
        label={_('AI')}
        icon={<IconAI aria-hidden='true' className='h-5 w-5' />}
        active={activeTab === 'ai'}
        onClick={() => onTabChange('ai')}
      />
    </div>
  );
};

export default NotebookTabNavigation;
