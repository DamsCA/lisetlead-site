import { useThemeStore } from '@/store/themeStore';
import { IconLibrary, IconReading, IconSettings } from '@/components/icons/lisetlead';
import { useTranslation } from '@/hooks/useTranslation';
import { BoutonAnnonces, BoutonAvis } from '@/components/Annonces';

/** Height of the bar above the safe area, so the shelf can leave room for it. */
export const LIBRARY_TAB_BAR_HEIGHT = 84;

// Five places on a phone since 30 Nov 2026: slightly narrower buttons, and the
// word « Bibliothèque » only where it fits.
const BOUTON_BARRE = 'text-neutral-content flex h-12 w-11 items-center justify-center rounded-full';

interface LibraryTabBarProps {
  onOpenReading: (() => void) | null;
  onOpenSettings: () => void;
}

/**
 * The phone's bottom bar: the library (here), back to the book in progress,
 * the news and the opinions (30 Nov 2026), and the settings. Hidden on wide
 * screens, where the header holds them.
 */
const LibraryTabBar: React.FC<LibraryTabBarProps> = ({ onOpenReading, onOpenSettings }) => {
  const _ = useTranslation();
  const { safeAreaInsets } = useThemeStore();
  const bottomInset = safeAreaInsets?.bottom ?? 0;

  return (
    <nav
      aria-label={_('Main Navigation')}
      className='lel-glass fixed inset-x-3 z-30 flex items-center justify-around rounded-[1.75rem] px-2 sm:hidden'
      style={{ height: LIBRARY_TAB_BAR_HEIGHT - 16, bottom: bottomInset + 12 }}
    >
      <span
        aria-current='page'
        className='text-base-content flex h-12 items-center gap-2 rounded-full bg-[#e8c06a]/30 px-[14px] text-sm font-bold'
      >
        <IconLibrary aria-hidden='true' className='h-5 w-5' />
        <span className='max-[380px]:sr-only'>{_('Library')}</span>
      </span>
      <button
        type='button'
        aria-label={_('Continue Reading')}
        onClick={onOpenReading ?? undefined}
        disabled={!onOpenReading}
        className={`${BOUTON_BARRE} disabled:opacity-40`}
      >
        <IconReading aria-hidden='true' className='h-[22px] w-[22px]' />
      </button>
      <BoutonAnnonces className={BOUTON_BARRE} />
      <BoutonAvis className={BOUTON_BARRE} />
      <button
        type='button'
        aria-label={_('Settings')}
        onClick={onOpenSettings}
        className={BOUTON_BARRE}
      >
        <IconSettings aria-hidden='true' className='h-[22px] w-[22px]' />
      </button>
    </nav>
  );
};

export default LibraryTabBar;
