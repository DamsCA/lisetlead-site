'use client';

import { useEffect } from 'react';
import { useEnv } from '@/context/EnvContext';
import { isTauriAppPlatform } from '@/services/environment';
import { useThemeStore } from '@/store/themeStore';
import { getStatusBarHeight, setSystemUIVisibility } from '@/utils/bridge';

const Bande = () => {
  const { appService } = useEnv();
  const { safeAreaInsets, statusBarHeight, setStatusBarHeight, showSystemUI } = useThemeStore();
  const android = !!appService?.isAndroidApp;

  useEffect(() => {
    if (!appService?.isMobileApp) return;
    // Light characters: the band is night blue, whatever the reader's theme.
    // The next screen puts its own back (hooks/useTheme).
    setSystemUIVisibility({ visible: true, darkMode: true }).catch(() => {});
    showSystemUI();
    if (!appService.isAndroidApp) return;
    getStatusBarHeight()
      .then(({ height }) => {
        if (height && height > 0) setStatusBarHeight(height / window.devicePixelRatio);
      })
      .catch(() => {});
  }, [appService, showSystemUI, setStatusBarHeight]);

  // Android gives only the camera's cutout: 0 on a phone without one, under a
  // status bar that is there all the same. Until the iPhone has answered, CSS knows.
  const haut = safeAreaInsets?.top ?? 0;
  const height = android
    ? Math.max(haut, statusBarHeight)
    : haut || 'env(safe-area-inset-top, 0px)';

  return <div aria-hidden='true' className='sticky top-0 z-20 bg-[#101728]' style={{ height }} />;
};

/**
 * Phone apps only: the band behind the phone's clock and battery, on the pages
 * made for the site too (utils/pagesDeTexte.ts, LegalPage). First child of the
 * `main` that scrolls: the page starts under it, and passes under it.
 */
export default function BandeHaut() {
  return isTauriAppPlatform() ? <Bande /> : null;
}
