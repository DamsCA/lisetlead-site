import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const saveSysSettings = vi.hoisted(() => vi.fn());
const translate = vi.hoisted(() => vi.fn(async () => ['Au fond du terrier du lapin']));
const readSettings = vi.hoisted(() => ({
  translateTargetLang: '',
  translationProvider: 'google',
  highlightStyle: 'highlight',
}));

vi.mock('@/helpers/settings', () => ({ saveSysSettings }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService: null }) }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ token: null }) }));
vi.mock('@/store/themeStore', () => ({ useThemeStore: () => ({ safeAreaInsets: null }) }));
vi.mock('@/store/deviceStore', () => ({
  useDeviceControlStore: () => ({
    acquireBackKeyInterception: vi.fn(),
    releaseBackKeyInterception: vi.fn(),
  }),
}));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (s: string) => s }));
vi.mock('@/store/settingsStore', () => {
  const state = { settings: { globalReadSettings: readSettings } };
  const useSettingsStore = () => state;
  useSettingsStore.getState = () => state;
  return { useSettingsStore };
});
vi.mock('@/hooks/useTranslator', () => {
  const translators = [
    { name: 'google', label: 'Google' },
    { name: 'azure', label: 'Azure' },
  ];
  return { useTranslator: () => ({ translate, translators }) };
});
vi.mock('@/services/translators', () => ({
  getTranslators: () => [{ name: 'google' }, { name: 'azure' }],
  isTranslatorAvailable: () => true,
  getTranslatorDisplayLabel: (t: { label: string }) => t.label,
}));
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  getLocale: () => 'fr-FR',
}));

// jsdom has none; the bubble only uses it to follow its own height.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

import TranslatorPopup from '@/app/reader/components/annotator/TranslatorPopup';

const show = () =>
  render(
    <TranslatorPopup
      text='Down the Rabbit Hole'
      position={{ dir: 'down', point: { x: 10, y: 10 } }}
      trianglePosition={{ dir: 'down', point: { x: 150, y: 10 } }}
      popupWidth={480}
      popupHeight={265}
      onDismiss={vi.fn()}
    />,
  );

beforeEach(() => {
  saveSysSettings.mockClear();
});
afterEach(cleanup);

describe('the translation of a chosen passage', () => {
  test('is written in the page’s own colours, never white on white', async () => {
    const { container } = show();
    expect(await screen.findByText('Au fond du terrier du lapin')).toBeTruthy();
    expect(screen.getByText('Down the Rabbit Hole')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/text-white|bg-gray-/);
  });

  test('names the language it goes to instead of « system language »', async () => {
    show();
    await screen.findByText('Au fond du terrier du lapin');
    const to = screen.getByRole('combobox', { name: 'Translated Text' }) as HTMLSelectElement;
    expect(to.selectedOptions[0]!.textContent).toBe('Français');
  });

  test('keeps the language and the service for the next time', async () => {
    show();
    await screen.findByText('Au fond du terrier du lapin');
    fireEvent.change(screen.getByRole('combobox', { name: 'Translated Text' }), {
      target: { value: 'es' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Translation Service' }), {
      target: { value: 'azure' },
    });
    await waitFor(() => expect(saveSysSettings).toHaveBeenCalledTimes(2));
    expect(saveSysSettings).toHaveBeenNthCalledWith(
      1,
      {},
      'globalReadSettings',
      expect.objectContaining({ translateTargetLang: 'es', highlightStyle: 'highlight' }),
    );
    expect(saveSysSettings).toHaveBeenNthCalledWith(
      2,
      {},
      'globalReadSettings',
      expect.objectContaining({ translationProvider: 'azure' }),
    );
  });
});
