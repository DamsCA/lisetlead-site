import clsx from 'clsx';
import { useEffect, useRef } from 'react';
import { LuChevronLeft } from 'react-icons/lu';
import { useEnv } from '@/context/EnvContext';
import { useDeviceControlStore } from '@/store/deviceStore';
import { useThemeStore } from '@/store/themeStore';
import { eventDispatcher } from '@/utils/event';

// What the month's screens share: the night-blue page, the gold button, Back.

/**
 * What the phone keeps for itself on each side of the screen. Android gives only
 * the camera's cutout: on a phone without one the top is 0, under the status bar
 * these screens leave visible.
 */
export const useMarges = () => {
  const { safeAreaInsets, systemUIVisible, statusBarHeight } = useThemeStore();
  const { top = 0, right = 0, bottom = 0, left = 0 } = safeAreaInsets ?? {};
  return { top: systemUIVisible ? Math.max(top, statusBarHeight) : top, right, bottom, left };
};

export const Cadre: React.FC<{ children: React.ReactNode; pied?: React.ReactNode }> = ({
  children,
  pied,
}) => {
  const { top, right, bottom, left } = useMarges();
  return (
    <main
      className='fixed inset-0 flex select-none flex-col overflow-hidden bg-[#0b1120] bg-[radial-gradient(120%_62%_at_50%_-8%,#2a3a6b_0%,#152040_46%,#0b1120_100%)] text-[#f3ecdd] antialiased'
      style={{ paddingLeft: left, paddingRight: right }}
    >
      <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
        <div
          className='mx-auto flex min-h-full w-full max-w-md flex-col px-6'
          style={{ paddingTop: top + 12, paddingBottom: pied ? 16 : bottom + 20 }}
        >
          {children}
        </div>
      </div>
      {pied && (
        <div
          className='mx-auto w-full max-w-md px-6 pt-3'
          style={{ paddingBottom: Math.max(bottom, 8) + 12 }}
        >
          {pied}
        </div>
      )}
    </main>
  );
};

export const BoutonOr: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  className,
  ...props
}) => (
  <button
    type='button'
    className={clsx(
      'min-h-14 w-full rounded-full bg-[#e8c06a] px-4 text-[17px] font-bold text-[#101728]',
      'shadow-[0_14px_34px_-14px_rgba(232,192,106,0.85)] transition-transform duration-200 active:scale-[0.98]',
      'disabled:opacity-55 disabled:shadow-none',
      className,
    )}
    {...props}
  />
);

export const BoutonDiscret: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({
  className,
  ...props
}) => (
  <button
    type='button'
    className={clsx(
      'min-h-12 w-full px-4 text-[15px] font-medium text-[#f3ecdd]/75 active:text-[#f3ecdd]',
      className,
    )}
    {...props}
  />
);

export const Retour: React.FC<{ onClick: () => void; label?: string; className?: string }> = ({
  onClick,
  label = 'Retour',
  className,
}) => (
  <button
    type='button'
    aria-label={label}
    onClick={onClick}
    className={clsx(
      '-ms-3 flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[#f3ecdd]/80 active:bg-white/10',
      className,
    )}
  >
    <LuChevronLeft aria-hidden className='h-6 w-6' />
  </button>
);

/** Android's Back key does the same as the screen's own way back; null leaves it to the phone. */
export const useRetour = (retour: (() => void) | null) => {
  const { appService } = useEnv();
  const { acquireBackKeyInterception, releaseBackKeyInterception } = useDeviceControlStore();
  const dernier = useRef(retour);
  dernier.current = retour;
  const actif = !!retour && !!appService?.isAndroidApp;
  useEffect(() => {
    if (!actif) return;
    const surTouche = (e: CustomEvent) => {
      if (e.detail?.keyName !== 'Back' || !dernier.current) return false;
      dernier.current();
      return true;
    };
    acquireBackKeyInterception();
    eventDispatcher.onSync('native-key-down', surTouche);
    return () => {
      releaseBackKeyInterception();
      eventDispatcher.offSync('native-key-down', surTouche);
    };
  }, [actif, acquireBackKeyInterception, releaseBackKeyInterception]);
};
