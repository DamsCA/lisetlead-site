import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import LibraryEmptyState from '@/app/library/components/LibraryEmptyState';
import { LIBRARY_TAB_BAR_HEIGHT } from '@/app/library/components/LibraryTabBar';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, options?: Record<string, string | number>) => {
    if (!options) return key;
    return key.replace(/{{(\w+)}}/g, (_match, name) => String(options[name] ?? ''));
  },
}));

const useAuthMock = vi.fn();
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => useAuthMock(),
}));

const navigateToLoginMock = vi.fn();
const routerStub = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
vi.mock('@/hooks/useAppRouter', () => ({
  useAppRouter: () => routerStub,
}));
vi.mock('@/utils/nav', () => ({
  navigateToLogin: (...args: unknown[]) => navigateToLoginMock(...args),
}));

vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => ({ safeAreaInsets: { top: 62, right: 0, bottom: 34, left: 0 } }),
}));

const useEnvMock = vi.fn();
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => useEnvMock(),
}));

// The guided month is in the store apps only.
const mois = vi.hoisted(() => ({ carte: null as null | (() => React.ReactNode) }));
vi.mock('@/app/library/components/moisEnTete', () => ({
  get CarteMois() {
    return mois.carte;
  },
}));

afterEach(() => {
  cleanup();
  useAuthMock.mockReset();
  navigateToLoginMock.mockReset();
  useEnvMock.mockReset();
  mois.carte = null;
});

describe('LibraryEmptyState', () => {
  it('renders title, desktop description, and the import CTA when logged out on desktop', () => {
    useEnvMock.mockReturnValue({ appService: { isMobile: false } });
    useAuthMock.mockReturnValue({ user: null });
    render(<LibraryEmptyState onImport={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Start your library' })).toBeTruthy();
    expect(screen.getByText(/drop a book anywhere on this window/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Import Books' })).toBeTruthy();
    // This edition has no Readest account (READEST_CLOUD_ENABLED is off): no sign-in prompt.
    expect(screen.queryByRole('button', { name: 'Sign in to sync your library' })).toBeNull();
  });

  it('renders mobile description (no drag-drop language) when appService.isMobile', () => {
    useEnvMock.mockReturnValue({ appService: { isMobile: true } });
    useAuthMock.mockReturnValue({ user: null });
    render(<LibraryEmptyState onImport={vi.fn()} />);

    expect(screen.getByText(/pick a book from your device/i)).toBeTruthy();
    expect(screen.queryByText(/drop a book anywhere on this window/i)).toBeNull();
  });

  // 27 Dec 2026: on an iPhone the bottom bar was over « Import Books ».
  it("leaves room for the phone's bottom bar, and only on a phone", () => {
    useAuthMock.mockReturnValue({ user: null });
    useEnvMock.mockReturnValue({ appService: { isMobile: true } });
    const phone = render(<LibraryEmptyState onImport={vi.fn()} />);
    expect((phone.container.firstElementChild as HTMLElement).style.paddingBottom).toBe(
      `${LIBRARY_TAB_BAR_HEIGHT + 34}px`,
    );
    phone.unmount();

    useEnvMock.mockReturnValue({ appService: { isMobile: false } });
    const desktop = render(<LibraryEmptyState onImport={vi.fn()} />);
    expect((desktop.container.firstElementChild as HTMLElement).style.paddingBottom).toBe('');
  });

  // 27 Dec 2026: on an iPhone the month was floating in the middle, a hole above it.
  it('has the guided month right under the header, outside of the message', () => {
    useEnvMock.mockReturnValue({ appService: { isMobile: true } });
    useAuthMock.mockReturnValue({ user: null });
    mois.carte = () => <button type='button'>A book in 30 sessions</button>;
    const { container } = render(<LibraryEmptyState onImport={vi.fn()} />);

    const page = container.firstElementChild as HTMLElement;
    expect(page.firstElementChild).toBe(
      screen.getByRole('button', { name: 'A book in 30 sessions' }),
    );
    expect(page.className).toContain('justify-start');
    expect(page.className).toContain('self-stretch');
  });

  it('hides the sync button when the user is logged in', () => {
    useEnvMock.mockReturnValue({ appService: { isMobile: false } });
    useAuthMock.mockReturnValue({ user: { id: 'stub-user' } });
    render(<LibraryEmptyState onImport={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Import Books' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in to sync your library' })).toBeNull();
  });

  it('calls onImport when the Import Books button is clicked', () => {
    useEnvMock.mockReturnValue({ appService: { isMobile: false } });
    useAuthMock.mockReturnValue({ user: null });
    const handleImport = vi.fn();
    render(<LibraryEmptyState onImport={handleImport} />);

    fireEvent.click(screen.getByRole('button', { name: 'Import Books' }));

    expect(handleImport).toHaveBeenCalledTimes(1);
  });
});
