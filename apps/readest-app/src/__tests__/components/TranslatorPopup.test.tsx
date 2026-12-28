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
const translator = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useTranslator', () => {
  const translators = [
    { name: 'google', label: 'Google' },
    { name: 'azure', label: 'Azure' },
    { name: 'ai', label: 'IA' },
  ];
  return {
    useTranslator: (options: unknown) => {
      translator(options);
      return { translate, translators };
    },
  };
});
vi.mock('@/services/translators', () => ({
  getTranslators: () => [{ name: 'google' }, { name: 'azure' }, { name: 'ai' }],
  isTranslatorAvailable: () => true,
  // « ai » needs an account: a visitor is given Google.
  resolveTranslator: (name: string, signedIn: boolean) =>
    name === 'ai' && !signedIn ? { name: 'google' } : { name },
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

import TranslatorPopup, { wordTargetLang } from '@/app/reader/components/annotator/TranslatorPopup';

const show = (bookLang = 'en') =>
  render(
    <TranslatorPopup
      text='Down the Rabbit Hole'
      bookLang={bookLang}
      position={{ dir: 'down', point: { x: 10, y: 10 } }}
      trianglePosition={{ dir: 'down', point: { x: 150, y: 10 } }}
      popupWidth={480}
      popupHeight={265}
      onDismiss={vi.fn()}
    />,
  );

beforeEach(() => {
  saveSysSettings.mockClear();
  translator.mockClear();
  readSettings.translateTargetLang = '';
  readSettings.translationProvider = 'google';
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

  test('goes to French, and never stays in the language of the book', async () => {
    // What every reader who had chosen nothing had until 28 Dec 2026: « EN », so
    // that « looked » was translated « looked ».
    readSettings.translateTargetLang = 'EN';
    show('en');
    await screen.findByText('Au fond du terrier du lapin');
    expect(translator).toHaveBeenLastCalledWith(expect.objectContaining({ targetLang: 'fr' }));
    const to = screen.getByRole('combobox', { name: 'Translated Text' }) as HTMLSelectElement;
    expect(to.value).toBe('fr');

    // A French phone: a French book goes to English, a picked language stays.
    expect(wordTargetLang('', 'en-US')).toBe('fr');
    expect(wordTargetLang('', 'fr')).toBe('en');
    expect(wordTargetLang('es', 'en')).toBe('es');
  });

  test('names the service at work, not one that needs an account', async () => {
    readSettings.translationProvider = 'ai';
    show();
    await screen.findByText('Au fond du terrier du lapin');
    const by = screen.getByRole('combobox', { name: 'Translation Service' }) as HTMLSelectElement;
    expect(by.value).toBe('google');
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
