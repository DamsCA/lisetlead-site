import { ViewSettings } from '@/types/book';
import { SystemSettings } from '@/types/settings';
import { EnvConfigType } from '@/services/environment';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { getStyles } from '@/utils/style';

/**
 * Resolve the effective background texture for the library page (issue #4743).
 * The library texture is stored separately from the reader's, but each field
 * falls back to the reader/global value when unset — so the bookshelf inherits
 * the current look until the user explicitly picks a library texture, then
 * decouples per-field. Returns a `ViewSettings` so it can be handed straight to
 * `useBackgroundTexture().applyBackgroundTexture`.
 */
export const getLibraryViewSettings = (settings: SystemSettings): ViewSettings => {
  // globalViewSettings can be absent on the very first renders — the store
  // starts as `{} as SystemSettings` until appService.loadSettings() runs — so
  // every read is optional and falls back to a no-texture default.
  const globalViewSettings = settings.globalViewSettings;
  return {
    ...globalViewSettings,
    backgroundTextureId:
      settings.libraryBackgroundTextureId ?? globalViewSettings?.backgroundTextureId ?? 'none',
    backgroundOpacity:
      settings.libraryBackgroundOpacity ?? globalViewSettings?.backgroundOpacity ?? 0.6,
    backgroundSize: settings.libraryBackgroundSize ?? globalViewSettings?.backgroundSize ?? 'cover',
  };
};

/**
 * Applies and writes several view settings at once. They become the reader's
 * choice for every book, unless `skipGlobal`, or the book is on « Appliquer à ce
 * livre »: then they are this book's only.
 *
 * The settings in memory change before the first `await`, so a caller may read
 * them right after the call.
 */
export const saveViewChoices = async (
  envConfig: EnvConfigType,
  bookKey: string,
  choices: Partial<ViewSettings>,
  skipGlobal = false,
  applyStyles = true,
) => {
  const { settings, setSettings, saveSettings } = useSettingsStore.getState();
  const { bookKeys, getView, getViewState, getViewSettings, setViewSettings } =
    useReaderStore.getState();
  const { getConfig, saveConfig } = useBookDataStore.getState();
  const keys = Object.keys(choices) as (keyof ViewSettings)[];

  const applyTo = (bookKey: string) => {
    const viewSettings = getViewSettings(bookKey);
    if (!bookKey || !viewSettings) return false;
    if (keys.every((key) => viewSettings[key] === choices[key])) return false;
    Object.assign(viewSettings, choices);
    setViewSettings(bookKey, viewSettings);
    if (applyStyles) {
      const view = getView(bookKey);
      view?.renderer.setStyles?.(getStyles(viewSettings));
    }
    return true;
  };
  // With the settings as they are after the change: written next to the old
  // ones, a choice made for every book was kept as this book's own.
  const saveBook = async (bookKey: string, settings: SystemSettings) => {
    const config = getConfig(bookKey);
    if (getViewState(bookKey)?.isPrimary && config) {
      await saveConfig(envConfig, bookKey, config, settings);
    }
  };

  const isSettingsGlobal = getViewSettings(bookKey)?.isGlobal ?? true;
  if (isSettingsGlobal && !skipGlobal) {
    // Build a NEW settings object (and a NEW globalViewSettings) so the
    // settingsStore subscriber that gates replica push fires — it compares
    // `state.settings !== prev.settings`, so an in-place mutation followed
    // by setSettings(same_ref) silently bypasses the publish path and
    // whitelisted writes (userStylesheet, userUIStylesheet) only ship
    // on the next unrelated setSettings call.
    const nextSettings: SystemSettings = {
      ...settings,
      globalViewSettings: { ...settings.globalViewSettings, ...choices },
    };
    setSettings(nextSettings);
    const changed = bookKeys.filter(applyTo);
    // The choice first: the app may be closed right after the tap.
    await saveSettings(envConfig, nextSettings);
    for (const bookKey of changed) await saveBook(bookKey, nextSettings);
  } else if (bookKey && applyTo(bookKey)) {
    await saveBook(bookKey, settings);
  }
};

export const saveViewSettings = async <K extends keyof ViewSettings>(
  envConfig: EnvConfigType,
  bookKey: string,
  key: K,
  value: ViewSettings[K],
  skipGlobal = false,
  applyStyles = true,
) =>
  saveViewChoices(
    envConfig,
    bookKey,
    { [key]: value } as unknown as Partial<ViewSettings>,
    skipGlobal,
    applyStyles,
  );

export const saveSysSettings = async <K extends keyof SystemSettings>(
  envConfig: EnvConfigType,
  key: K,
  value: SystemSettings[K],
) => {
  const { settings, setSettings, saveSettings } = useSettingsStore.getState();
  if (settings[key] !== value) {
    settings[key] = value;
    setSettings(settings);
    await saveSettings(envConfig, settings);
  }
};

/**
 * « Traduire » switched on (or off) in a book: the next one in another language,
 * never opened yet, starts the same way (bookService, loadBookConfig). It was to
 * be switched on again in every new book (28 Dec 2026).
 */
export const rememberTranslating = (envConfig: EnvConfigType, on: boolean) => {
  const { globalReadSettings } = useSettingsStore.getState().settings;
  if (!!globalReadSettings.translateNewBooks === on) return;
  return saveSysSettings(envConfig, 'globalReadSettings', {
    ...globalReadSettings,
    translateNewBooks: on,
  });
};
