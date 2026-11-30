import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AboutWindow, setAboutDialogVisible } from '@/components/AboutWindow';
import { APP_DISPLAY_NAME, getModifiedOn } from '@/services/constants';

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, options?: Record<string, string | number>) => {
    if (!options) return key;
    return key.replace(/{{(\w+)}}/g, (_match, name) => String(options[name] ?? ''));
  },
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ appService: { hasUpdater: false } }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { updateChannel: 'stable' } }),
}));
vi.mock('@/utils/ua', () => ({ parseWebViewInfo: () => 'test' }));
vi.mock('next/image', () => ({
  // biome-ignore lint/a11y/useAltText: the test stub passes alt through
  default: (props: Record<string, unknown>) => <img {...props} />,
}));

afterEach(cleanup);

const openAbout = () => {
  render(<AboutWindow />);
  act(() => setAboutDialogVisible(true));
};

describe('AboutWindow licence notices (AGPL-3.0)', () => {
  it('says the app is free software, with the date it was modified', () => {
    openAbout();
    const modifiedOn = new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(
      new Date(getModifiedOn()),
    );
    expect(
      screen.getByText(`${APP_DISPLAY_NAME} is free software, modified on ${modifiedOn}.`),
    ).toBeTruthy();
    // The notice no longer names the upstream project (owner's choice, 28 Nov 2026).
    expect(screen.queryByText(/Readest/)).toBeNull();
  });

  it('keeps the original copyright notice', () => {
    openAbout();
    expect(screen.getByText(/Bilingify LLC/)).toBeTruthy();
  });

  it('links to the complete source code of this version and to the licence', () => {
    openAbout();
    // /code-source is our own address for the source; it redirects to the repo.
    const source = screen.getByRole('link', { name: 'Source code' });
    expect(source.getAttribute('href')).toBe('/code-source');
    expect(
      screen
        .getByRole('link', { name: 'GNU Affero General Public License v3.0' })
        .getAttribute('href'),
    ).toBe('https://www.gnu.org/licenses/agpl-3.0.html');
    expect(screen.queryByRole('link', { name: 'Readest' })).toBeNull();
  });

  it('offers no update check of its own in a store build', () => {
    openAbout();
    expect(screen.queryByRole('button', { name: 'Check Update' })).toBeNull();
  });
});
