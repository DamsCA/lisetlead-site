import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BandeHaut from '@/components/BandeHaut';
import { useThemeStore } from '@/store/themeStore';

let appli = true;
let telephone = {};
const setSystemUIVisibility = vi.fn(async (_: unknown) => ({ success: true }));
const getStatusBarHeight = vi.fn(async () => ({ height: 28 }));

vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: telephone }) }));
vi.mock('@/services/environment', async (vrai) => ({
  ...(await vrai<typeof import('@/services/environment')>()),
  isTauriAppPlatform: () => appli,
}));
vi.mock('@/utils/bridge', async (vrai) => ({
  ...(await vrai<typeof import('@/utils/bridge')>()),
  setSystemUIVisibility: (r: unknown) => setSystemUIVisibility(r),
  getStatusBarHeight: () => getStatusBarHeight(),
}));

const marges = (top: number) => ({ top, right: 0, bottom: 0, left: 0 });
const bande = (c: HTMLElement) => c.firstElementChild as HTMLElement | null;

beforeEach(() => {
  appli = true;
  vi.clearAllMocks();
  useThemeStore.setState({
    safeAreaInsets: marges(0),
    statusBarHeight: 24,
    systemUIVisible: false,
  });
});
afterEach(cleanup);

describe('BandeHaut', () => {
  it('draws nothing on the site', () => {
    appli = false;
    telephone = {};
    const { container } = render(<BandeHaut />);
    expect(bande(container)).toBeNull();
    expect(setSystemUIVisibility).not.toHaveBeenCalled();
  });

  it('keeps the place of the clock on an iPhone, with light characters', () => {
    telephone = { isMobileApp: true, isIOSApp: true };
    useThemeStore.setState({ safeAreaInsets: marges(59) });
    const { container } = render(<BandeHaut />);
    expect(bande(container)?.style.height).toBe('59px');
    expect(setSystemUIVisibility).toHaveBeenCalledWith({ visible: true, darkMode: true });
    expect(getStatusBarHeight).not.toHaveBeenCalled();
  });

  it('keeps the place of the status bar on an Android phone without a cutout', async () => {
    telephone = { isMobileApp: true, isAndroidApp: true };
    const { container } = render(<BandeHaut />);
    expect(bande(container)?.style.height).toBe('24px');
    await waitFor(() => expect(bande(container)?.style.height).toBe('28px'));
    expect(useThemeStore.getState().systemUIVisible).toBe(true);
  });

  it('keeps the place of a cutout higher than the status bar', async () => {
    telephone = { isMobileApp: true, isAndroidApp: true };
    useThemeStore.setState({ safeAreaInsets: marges(41) });
    const { container } = render(<BandeHaut />);
    await waitFor(() => expect(useThemeStore.getState().statusBarHeight).toBe(28));
    expect(bande(container)?.style.height).toBe('41px');
  });
});
