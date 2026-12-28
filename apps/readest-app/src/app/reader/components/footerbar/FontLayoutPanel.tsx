import React, { useCallback } from 'react';
import { IconNext, IconReadingSettings } from '@/components/icons/lisetlead';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { saveViewChoices, saveViewSettings } from '@/helpers/settings';
import { getLocale } from '@/utils/misc';
import { Adjuster } from './Adjuster';
import { DockPanel } from './DockPanel';

const FONT_SIZE = { MIN: 8, MAX: 30, DEFAULT: 16 } as const;
const LINE_HEIGHT = { MIN: 0.8, MAX: 2.4, DEFAULT: 1.6 } as const;
const MARGIN = { MAX_PX: 88, MAX_GAP_PERCENT: 10, STEP: 10 } as const;

interface FontLayoutPanelProps {
  bookKey: string;
  actionTab: string;
  bottomOffset: string;
  forceMobileLayout: boolean;
}

/** The page's margins and the gap between its columns, as one share of the most. */
const marginShare = (marginPx: number, gapPercent: number) => {
  const share = ((marginPx / MARGIN.MAX_PX + gapPercent / MARGIN.MAX_GAP_PERCENT) / 2) * 100;
  return Math.min(100, Math.round(share / MARGIN.STEP) * MARGIN.STEP);
};

export const FontLayoutPanel: React.FC<FontLayoutPanelProps> = ({
  bookKey,
  actionTab,
  bottomOffset,
  forceMobileLayout,
}) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { getView, getViewSettings, setHoveredBookKey } = useReaderStore();
  const { setSettingsDialogBookKey, setSettingsDialogOpen } = useSettingsStore();
  const viewSettings = getViewSettings(bookKey);
  const view = getView(bookKey);

  const handleMarginChange = useCallback(
    (value: number) => {
      const currentViewSettings = getViewSettings(bookKey);
      if (!currentViewSettings) return;

      const marginPx = Math.round((value / 100) * MARGIN.MAX_PX);
      const gapPercent = Math.round((value / 100) * MARGIN.MAX_GAP_PERCENT);
      const margins = {
        marginTopPx: marginPx,
        marginBottomPx: marginPx / 2,
        marginLeftPx: marginPx / 2,
        marginRightPx: marginPx / 2,
        gapPercent,
      };
      saveViewChoices(envConfig, bookKey, margins, false, false);
      view?.renderer.setAttribute('margin', `${marginPx}px`);
      view?.renderer.setAttribute('gap', `${gapPercent}%`);

      if (currentViewSettings?.scrolled) {
        view?.renderer.setAttribute('flow', 'scrolled');
      }
    },
    [envConfig, bookKey, view, getViewSettings],
  );

  const openSettings = () => {
    setHoveredBookKey('');
    setSettingsDialogBookKey(bookKey);
    setSettingsDialogOpen(true);
  };

  return (
    <DockPanel
      open={actionTab === 'font'}
      label={_('Text')}
      bottomOffset={bottomOffset}
      forceMobileLayout={forceMobileLayout}
    >
      <Adjuster
        label={_('Font Size')}
        value={viewSettings?.defaultFontSize ?? FONT_SIZE.DEFAULT}
        min={FONT_SIZE.MIN}
        max={FONT_SIZE.MAX}
        step={1}
        format={String}
        onChange={(value) => saveViewSettings(envConfig, bookKey, 'defaultFontSize', value)}
      />
      <Adjuster
        label={_('Line Spacing')}
        value={viewSettings?.lineHeight ?? LINE_HEIGHT.DEFAULT}
        min={LINE_HEIGHT.MIN}
        max={LINE_HEIGHT.MAX}
        step={0.1}
        format={(value) => value.toLocaleString(getLocale(), { minimumFractionDigits: 1 })}
        onChange={(value) => saveViewSettings(envConfig, bookKey, 'lineHeight', value)}
      />
      <Adjuster
        label={_('Page Margin')}
        value={marginShare(viewSettings?.marginTopPx ?? 44, viewSettings?.gapPercent ?? 5)}
        min={0}
        max={100}
        step={MARGIN.STEP}
        format={(value) => `${value} %`}
        onChange={handleMarginChange}
      />
      <button
        type='button'
        onClick={openSettings}
        className='bg-base-content/[0.045] eink:border eink:border-base-content flex h-12 w-full items-center gap-3 rounded-2xl px-4 text-[0.95rem] active:scale-[0.99]'
      >
        <IconReadingSettings size={20} aria-hidden='true' className='shrink-0' />
        <span className='min-w-0 flex-1 text-start'>{_('Font & Layout')}</span>
        <IconNext size={18} aria-hidden='true' className='shrink-0 opacity-60 rtl:-scale-x-100' />
      </button>
    </DockPanel>
  );
};
