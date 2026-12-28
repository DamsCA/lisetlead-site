import clsx from 'clsx';
import { READEST_CLOUD_ENABLED } from '@/services/features';
import { isLivreFourni } from '@/libs/ouiread/livresFournis';
import React, { useEffect } from 'react';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { IconType } from 'react-icons';

import {
  IconAutoTheme,
  IconBookmark,
  IconFullscreen,
  IconImage,
  IconInfo,
  IconMinus,
  IconMoon,
  IconNext,
  IconParagraph,
  IconPlus,
  IconReadingSettings,
  IconScrolling,
  IconSearch,
  IconShare,
  IconSpeedReading,
  IconStrip,
  IconSun,
  IconSync,
  IconSyncProblem,
  IconText,
  IconTheme,
} from '@/components/icons/lisetlead';
import {
  MAX_ZOOM_LEVEL,
  MIN_ZOOM_LEVEL,
  ZOOM_STEP,
  MAX_CONTRAST,
  MIN_CONTRAST,
  CONTRAST_STEP,
} from '@/services/constants';
import { useEnv } from '@/context/EnvContext';
import { useAuth } from '@/context/AuthContext';
import { useThemeStore } from '@/store/themeStore';
import { useReaderStore } from '@/store/readerStore';
import { useBookDataStore } from '@/store/bookDataStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { getStyles } from '@/utils/style';
import { navigateToLogin } from '@/utils/nav';
import { getScrollGapAttr } from '@/utils/webtoon';
import { eventDispatcher } from '@/utils/event';
import { getMaxInlineSize } from '@/utils/config';
import dayjs from 'dayjs';
import { saveViewChoices, saveViewSettings } from '@/helpers/settings';
import { switchPdfTextMode } from '../utils/pdfTextMode';
import { tauriHandleToggleFullScreen } from '@/utils/window';
import Menu from '@/components/Menu';
import { Choice, RoundButton } from './parts';

interface ViewMenuProps {
  bookKey: string;
  setIsDropdownOpen?: (open: boolean) => void;
  onShowMetaHashDialog?: () => void;
}

/** One line of the menu: an icon, a name, and at its end what it does. */
const ROW =
  'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-1.5 text-start text-[0.95rem] leading-snug';

interface RowProps {
  Icon: IconType;
  iconClassName?: string;
  label: string;
  shortcut?: string;
}

const RowStart: React.FC<RowProps> = ({ Icon, iconClassName, label, shortcut }) => (
  <>
    <Icon size={20} aria-hidden='true' className={clsx('shrink-0', iconClassName)} />
    <span className='min-w-0 flex-1'>{label}</span>
    {shortcut && (
      <kbd className='text-neutral-content bg-base-content/[0.07] hidden shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium sm:block'>
        {shortcut}
      </kbd>
    )}
  </>
);

/** Something to do; a small arrow when it opens another screen. */
const Row: React.FC<RowProps & { opens?: boolean; onClick: () => void }> = ({
  opens,
  onClick,
  ...row
}) => (
  <button type='button' role='menuitem' onClick={onClick} className={ROW}>
    <RowStart {...row} />
    {opens && (
      <IconNext size={16} aria-hidden='true' className='shrink-0 opacity-50 rtl:rotate-180' />
    )}
  </button>
);

/** Something that is on or off. */
const SwitchRow: React.FC<
  RowProps & { checked: boolean; disabled?: boolean; hint?: string; onChange: () => void }
> = ({ checked, disabled, hint, onChange, ...row }) => (
  <label
    title={hint}
    className={clsx(ROW, disabled ? 'opacity-40' : 'hover:bg-base-content/[0.06] cursor-pointer')}
  >
    <RowStart {...row} />
    <input
      type='checkbox'
      role='switch'
      aria-checked={checked}
      className='toggle toggle-sm shrink-0'
      checked={checked}
      disabled={disabled}
      onChange={onChange}
    />
  </label>
);

/** A percentage, between a − and a +; touching it puts it back to 100 %. */
const PercentRow: React.FC<
  RowProps & {
    value: number;
    min: number;
    max: number;
    lessLabel: string;
    moreLabel: string;
    resetLabel: string;
    onLess: () => void;
    onMore: () => void;
    onReset: () => void;
  }
> = ({ value, min, max, lessLabel, moreLabel, resetLabel, onLess, onMore, onReset, ...row }) => (
  <div className={ROW}>
    <RowStart {...row} />
    <span className='flex shrink-0 items-center'>
      <RoundButton
        label={lessLabel}
        disabled={value <= min}
        onClick={onLess}
        className='bg-base-content/[0.07] h-9 w-9'
      >
        <IconMinus size={14} />
      </RoundButton>
      <button
        type='button'
        title={resetLabel}
        onClick={onReset}
        className='h-9 w-14 rounded-full text-center text-sm font-medium tabular-nums'
      >
        {Math.round(value)} %
      </button>
      <RoundButton
        label={moreLabel}
        disabled={value >= max}
        onClick={onMore}
        className='bg-base-content/[0.07] h-9 w-9'
      >
        <IconPlus size={14} />
      </RoundButton>
    </span>
  </div>
);

const Line = () => <hr aria-hidden='true' className='border-base-content/10 mx-3 my-1' />;

const ViewMenu: React.FC<ViewMenuProps> = ({
  bookKey,
  setIsDropdownOpen,
  onShowMetaHashDialog,
}) => {
  const _ = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const { envConfig, appService } = useEnv();
  const { getConfig, getBookData } = useBookDataStore();
  const { setSettingsDialogOpen, setSettingsDialogBookKey } = useSettingsStore();
  const { getView, getViewSettings, getViewState, getProgress } = useReaderStore();
  const config = getConfig(bookKey)!;
  const bookData = getBookData(bookKey)!;
  const viewSettings = getViewSettings(bookKey)!;
  const viewState = getViewState(bookKey);

  const { themeMode, isDarkMode, setThemeMode } = useThemeStore();
  const [isScrolledMode, setScrolledMode] = useState(viewSettings!.scrolled);
  const [webtoonMode, setWebtoonMode] = useState(viewSettings!.webtoonMode ?? false);
  const [isParagraphMode, setParagraphMode] = useState(
    viewSettings?.paragraphMode?.enabled ?? false,
  );
  const [zoomLevel, setZoomLevel] = useState(viewSettings!.zoomLevel!);
  const [contrast, setContrast] = useState(viewSettings!.contrast ?? 100);
  const [zoomMode, setZoomMode] = useState(viewSettings!.zoomMode!);
  const [spreadMode, setSpreadMode] = useState(viewSettings!.spreadMode!);
  const [keepCoverSpread, setKeepCoverSpread] = useState(viewSettings!.keepCoverSpread!);
  const [invertImgColorInDark, setInvertImgColorInDark] = useState(
    viewSettings!.invertImgColorInDark,
  );
  const [applyThemeToPDF, setApplyThemeToPDF] = useState(viewSettings!.applyThemeToPDF!);

  const zoomIn = () => setZoomLevel((prev) => Math.min(prev + ZOOM_STEP, MAX_ZOOM_LEVEL));
  const zoomOut = () => setZoomLevel((prev) => Math.max(prev - ZOOM_STEP, MIN_ZOOM_LEVEL));
  const resetZoom = () => setZoomLevel(100);
  const increaseContrast = () =>
    setContrast((prev) => Math.min(prev + CONTRAST_STEP, MAX_CONTRAST));
  const decreaseContrast = () =>
    setContrast((prev) => Math.max(prev - CONTRAST_STEP, MIN_CONTRAST));
  const resetContrast = () => setContrast(100);
  const toggleScrolledMode = () => setScrolledMode(!isScrolledMode);
  const toggleWebtoonMode = () => setWebtoonMode(!webtoonMode);
  const toggleParagraphMode = () => {
    setParagraphMode(!isParagraphMode);
    eventDispatcher.dispatch('toggle-paragraph-mode', { bookKey });
    setIsDropdownOpen?.(false);
  };

  const openFontLayoutMenu = () => {
    setIsDropdownOpen?.(false);
    setSettingsDialogBookKey(bookKey);
    setSettingsDialogOpen(true);
  };

  const handleFullScreen = () => {
    tauriHandleToggleFullScreen();
    setIsDropdownOpen?.(false);
  };

  const handleSync = () => {
    if (!user) {
      navigateToLogin(router);
      setIsDropdownOpen?.(false);
    } else {
      eventDispatcher.dispatch('sync-book-progress', { bookKey });
    }
  };

  const handleStartRSVP = () => {
    setIsDropdownOpen?.(false);
    eventDispatcher.dispatch('rsvp-start', { bookKey });
  };

  const handleShare = () => {
    setIsDropdownOpen?.(false);
    if (!bookData?.book) return;
    const progress = getProgress(bookKey);
    eventDispatcher.dispatch('show-share-dialog', {
      book: bookData.book,
      cfi: progress?.location ?? null,
    });
  };

  useEffect(() => {
    if (isScrolledMode === viewSettings!.scrolled) return;
    if (!isScrolledMode && webtoonMode) setWebtoonMode(false);
    saveViewSettings(envConfig, bookKey, 'scrolled', isScrolledMode, false, false);
    getView(bookKey)?.renderer.setAttribute('flow', isScrolledMode ? 'scrolled' : 'paginated');
    getView(bookKey)?.renderer.setAttribute(
      'max-inline-size',
      `${getMaxInlineSize(viewSettings)}px`,
    );
    getView(bookKey)?.renderer.setStyles?.(getStyles(viewSettings!));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isScrolledMode]);

  useEffect(() => {
    if (webtoonMode === viewSettings.webtoonMode) return;
    getView(bookKey)?.renderer.setAttribute('scroll-gap', getScrollGapAttr(webtoonMode));
    if (webtoonMode) {
      // Webtoon Mode implies scrolled flow + fit-width (scale-factor 100) so pages
      // fill the width without horizontal overflow/clipping. Reuse the existing
      // scrolled / zoomLevel effects rather than duplicating their renderer wiring.
      if (!isScrolledMode) setScrolledMode(true);
      if (zoomLevel !== 100) setZoomLevel(100);
    }
    const choices = webtoonMode ? { webtoonMode, scrolled: true } : { webtoonMode };
    saveViewChoices(envConfig, bookKey, choices, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webtoonMode]);

  useEffect(() => {
    if (zoomLevel === viewSettings.zoomLevel) return;
    saveViewSettings(envConfig, bookKey, 'zoomLevel', zoomLevel, true, true);
    if (bookData.bookDoc?.rendition?.layout === 'pre-paginated') {
      getView(bookKey)?.renderer.setAttribute('scale-factor', zoomLevel);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomLevel]);

  useEffect(() => {
    if (contrast === viewSettings.contrast) return;
    saveViewSettings(envConfig, bookKey, 'contrast', contrast, true, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contrast]);

  useEffect(() => {
    if (invertImgColorInDark === viewSettings.invertImgColorInDark) return;
    saveViewSettings(envConfig, bookKey, 'invertImgColorInDark', invertImgColorInDark);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invertImgColorInDark]);

  useEffect(() => {
    if (applyThemeToPDF === viewSettings.applyThemeToPDF) return;
    saveViewSettings(envConfig, bookKey, 'applyThemeToPDF', applyThemeToPDF);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyThemeToPDF]);

  useEffect(() => {
    if (zoomMode === viewSettings.zoomMode) return;
    getView(bookKey)?.renderer.setAttribute('zoom', zoomMode);
    saveViewSettings(envConfig, bookKey, 'zoomMode', zoomMode, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomMode]);

  useEffect(() => {
    if (spreadMode === viewSettings.spreadMode) return;
    getView(bookKey)?.renderer.setAttribute('spread', spreadMode);
    saveViewSettings(envConfig, bookKey, 'spreadMode', spreadMode, false, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spreadMode]);

  useEffect(() => {
    if (keepCoverSpread === viewSettings.keepCoverSpread) return;
    if (!bookData?.bookDoc?.sections?.length) return;
    const coverSide = bookData.bookDoc.dir === 'rtl' ? 'right' : 'left';
    bookData.bookDoc.sections[0]!.pageSpread = keepCoverSpread ? '' : coverSide;
    getView(bookKey)?.renderer.setAttribute('spread', spreadMode);
    saveViewSettings(envConfig, bookKey, 'keepCoverSpread', keepCoverSpread, true, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keepCoverSpread]);

  const lastSyncTime = Math.max(
    config?.lastSyncedAtConfig || 0,
    config?.lastSyncedAtNotes || 0,
    config?.lastPushedAtConfig || 0,
    config?.lastPushedAtNotes || 0,
  );

  const themeModes = [
    { mode: 'light', label: _('Light'), Icon: IconSun },
    { mode: 'dark', label: _('Dark'), Icon: IconMoon },
    { mode: 'auto', label: _('Auto'), Icon: IconAutoTheme },
  ] as const;

  return (
    <Menu
      className={clsx(
        'view-menu dropdown-content dropdown-right no-triangle z-20 mt-1.5 w-[21rem] border',
        'bgcolor-base-200 shadow-2xl',
      )}
      style={{
        maxWidth: `${window.innerWidth - 40}px`,
        marginRight: window.innerWidth < 640 ? '-36px' : '0px',
      }}
      onCancel={() => setIsDropdownOpen?.(false)}
    >
      <div role='radiogroup' aria-label={_('Theme')} className='mb-2 grid grid-cols-3 gap-2'>
        {themeModes.map(({ mode, label, Icon }) => {
          const selected = themeMode === mode;
          return (
            <button
              key={mode}
              type='button'
              role='radio'
              aria-checked={selected}
              onClick={() => setThemeMode(mode)}
              className={clsx(
                'flex h-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs font-medium',
                selected
                  ? 'eink:!bg-base-content eink:!text-base-100 !bg-[#e8c06a] !text-[#101728]'
                  : 'bg-base-content/[0.06] eink:border eink:border-base-content',
              )}
            >
              <Icon size={22} aria-hidden='true' />
              {label}
            </button>
          );
        })}
      </div>

      {bookData.bookDoc?.rendition?.layout === 'pre-paginated' && (
        <>
          <PercentRow
            Icon={IconSearch}
            label={_('Zoom')}
            value={zoomLevel}
            min={MIN_ZOOM_LEVEL}
            max={MAX_ZOOM_LEVEL}
            lessLabel={_('Zoom Out')}
            moreLabel={_('Zoom In')}
            resetLabel={_('Reset Zoom')}
            onLess={zoomOut}
            onMore={zoomIn}
            onReset={resetZoom}
          />
          <PercentRow
            Icon={IconAutoTheme}
            label={_('Contrast')}
            value={contrast}
            min={MIN_CONTRAST}
            max={MAX_CONTRAST}
            lessLabel={_('Decrease Contrast')}
            moreLabel={_('Increase Contrast')}
            resetLabel={_('Reset Contrast')}
            onLess={decreaseContrast}
            onMore={increaseContrast}
            onReset={resetContrast}
          />
          <div className='grid grid-cols-2 gap-2 px-3 py-1.5'>
            <Choice selected={spreadMode === 'none'} onClick={() => setSpreadMode('none')}>
              {_('One Page')}
            </Choice>
            <Choice selected={spreadMode === 'auto'} onClick={() => setSpreadMode('auto')}>
              {_('Two Pages')}
            </Choice>
            <Choice selected={zoomMode === 'fit-page'} onClick={() => setZoomMode('fit-page')}>
              {_('Whole Page')}
            </Choice>
            <Choice selected={zoomMode === 'fit-width'} onClick={() => setZoomMode('fit-width')}>
              {_('Full Width')}
            </Choice>
          </div>
          <SwitchRow
            Icon={IconBookmark}
            label={_('Separate Cover Page')}
            checked={keepCoverSpread}
            disabled={spreadMode === 'none'}
            onChange={() => setKeepCoverSpread(!keepCoverSpread)}
          />
          <SwitchRow
            Icon={IconStrip}
            label={_('Webtoon Mode')}
            checked={webtoonMode}
            onChange={toggleWebtoonMode}
          />
          <Line />
        </>
      )}

      <Row
        Icon={IconReadingSettings}
        label={_('Font & Layout')}
        shortcut='Shift+F'
        opens
        onClick={openFontLayoutMenu}
      />
      <SwitchRow
        Icon={IconScrolling}
        label={_('Scrolled Mode')}
        shortcut='Shift+J'
        checked={isScrolledMode}
        onChange={toggleScrolledMode}
      />
      {/* Neither exists on a comic or a scanned PDF: they are not shown there. */}
      {!bookData.isFixedLayout && (
        <>
          <SwitchRow
            Icon={IconParagraph}
            label={_('Paragraph Mode')}
            shortcut='Shift+P'
            checked={isParagraphMode}
            onChange={toggleParagraphMode}
          />
          <Row
            Icon={IconSpeedReading}
            label={_('Speed Reading Mode')}
            shortcut='Shift+V'
            opens
            onClick={handleStartRSVP}
          />
        </>
      )}
      {bookData.book?.format === 'PDF' && (
        <SwitchRow
          Icon={IconText}
          label={_('Text Mode')}
          hint={_('Reflow the text like an ebook: translation, voice and text size')}
          checked={!!bookData.bookDoc?.isPdfText}
          onChange={() => {
            setIsDropdownOpen?.(false);
            switchPdfTextMode(envConfig, bookKey, !bookData.bookDoc?.isPdfText);
          }}
        />
      )}
      {bookData.book?.format === 'PDF' &&
        bookData.isFixedLayout &&
        appService?.supportsCanvasContext2DFilter && (
          <SwitchRow
            Icon={IconTheme}
            label={_('Apply Theme Colors to PDF')}
            checked={applyThemeToPDF}
            onChange={() => setApplyThemeToPDF(!applyThemeToPDF)}
          />
        )}
      {isDarkMode && (
        <SwitchRow
          Icon={IconImage}
          label={_('Invert Image In Dark Mode')}
          checked={!!invertImgColorInDark}
          onChange={() => setInvertImgColorInDark(!invertImgColorInDark)}
        />
      )}
      {appService?.hasWindow && (
        <Row Icon={IconFullscreen} label={_('Fullscreen')} onClick={handleFullScreen} />
      )}

      {READEST_CLOUD_ENABLED && (
        <>
          <Line />
          <div className='flex items-center'>
            <Row
              Icon={user ? IconSync : IconSyncProblem}
              iconClassName={user && viewState?.syncing ? 'animate-reverse-spin' : ''}
              label={
                !user
                  ? _('Sign in to Sync')
                  : lastSyncTime
                    ? _('Synced {{time}}', {
                        time: dayjs(lastSyncTime).fromNow(),
                      })
                    : _('Never synced')
              }
              onClick={handleSync}
            />
            <RoundButton
              label={_('Sync Info')}
              className='me-[3px] h-9 w-9'
              onClick={() => {
                setIsDropdownOpen?.(false);
                onShowMetaHashDialog?.();
              }}
            >
              <IconInfo size={18} className='opacity-60' />
            </RoundButton>
          </div>
          {bookData?.book && !isLivreFourni(bookData.book) && (
            <Row Icon={IconShare} label={_('Share Book')} onClick={handleShare} />
          )}
        </>
      )}
    </Menu>
  );
};

export default ViewMenu;
