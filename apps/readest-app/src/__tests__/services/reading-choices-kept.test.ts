import { describe, expect, test } from 'vitest';
import { loadBookConfig } from '@/services/bookService';
import { getDefaultViewSettings, loadSettings } from '@/services/settingsService';
import type { Book } from '@/types/book';
import type { SystemSettings } from '@/types/settings';
import type { FileSystem } from '@/types/system';

// « Une fois que j'ai utilisé, ça ne reste pas. Je suis obligé de resélectionner
// à chaque fois » (28 Dec 2026): what was chosen in one book is there in the next.

const memoryFs = (files: Record<string, string>) =>
  ({
    exists: async (path: string) => path in files,
    readFile: async (path: string) => {
      if (!(path in files)) throw new Error(`no file ${path}`);
      return files[path];
    },
    writeFile: async (path: string, _base: string, content: string) => {
      files[path] = String(content);
    },
    getPrefix: async () => '/books',
  }) as unknown as FileSystem;

const ctx = (files: Record<string, string>) => ({
  fs: memoryFs(files),
  isMobile: true,
  isEink: false,
  isAppDataSandbox: false,
});

const book = (hash: string, format = 'EPUB') => ({ hash, format, title: hash }) as unknown as Book;

const settingsWith = (choices: Partial<SystemSettings['globalViewSettings']>) =>
  ({
    globalViewSettings: { ...getDefaultViewSettings(ctx({}) as never), ...choices },
  }) as unknown as SystemSettings;

describe('what is chosen stays, from one book to the next', () => {
  test('a book opened before the choice was made follows it', async () => {
    const files = {
      'a/config.json': JSON.stringify({
        viewSettings: { scrolled: false, defaultFontSize: 16, ttsRate: 1, ttsSleepTimer: 0 },
      }),
    };
    const settings = settingsWith({
      scrolled: true,
      defaultFontSize: 24,
      ttsRate: 1.35,
      ttsSleepTimer: 45,
    });

    const { viewSettings } = await loadBookConfig(memoryFs(files), book('a'), settings);

    expect(viewSettings).toMatchObject({
      scrolled: true,
      defaultFontSize: 24,
      ttsRate: 1.35,
      ttsSleepTimer: 45,
    });
  });

  test('a book never opened starts with the same choices', async () => {
    const settings = settingsWith({ scrolled: true, ttsSleepTimer: -1 });
    const { viewSettings } = await loadBookConfig(memoryFs({}), book('b'), settings);
    expect(viewSettings).toMatchObject({ scrolled: true, ttsSleepTimer: -1 });
  });

  test('a book given settings of its own keeps them', async () => {
    const files = {
      'c/config.json': JSON.stringify({ viewSettings: { isGlobal: false, scrolled: false } }),
    };
    const settings = settingsWith({ scrolled: true });
    const { viewSettings } = await loadBookConfig(memoryFs(files), book('c'), settings);
    expect(viewSettings).toMatchObject({ isGlobal: false, scrolled: false });
  });

  describe('translation, switched on in the last foreign book', () => {
    const english = { ...book('e'), primaryLanguage: 'en' } as Book;
    const translating = (choices = {}, on = true) =>
      ({
        ...settingsWith({ translateTargetLang: 'fr', ...choices }),
        globalReadSettings: { translateNewBooks: on },
      }) as unknown as SystemSettings;
    const opened = async (b: Book, settings: SystemSettings, config?: object) => {
      const files: Record<string, string> = config
        ? { [`${b.hash}/config.json`]: JSON.stringify(config) }
        : {};
      return (await loadBookConfig(memoryFs(files), b, settings)).viewSettings?.translationEnabled;
    };

    test('is on in the next one, from its first page', async () => {
      expect(await opened(english, translating())).toBe(true);
      // What an import writes before the book is ever opened.
      expect(await opened(english, translating(), { schemaVersion: 1, updatedAt: 0 })).toBe(true);
    });

    test('stays off once the reader switched it off, there or in the last book', async () => {
      const read = { progress: [3, 200], location: 'epubcfi(/6/4!/4/2)' };
      expect(await opened(english, translating(), read)).toBe(false);
      expect(await opened(english, translating({}, false))).toBe(false);
    });

    test('never touches a book in his own language, a PDF, or a rewrite', async () => {
      expect(await opened({ ...english, primaryLanguage: 'fr' }, translating())).toBe(false);
      expect(await opened({ ...english, primaryLanguage: undefined }, translating())).toBe(false);
      expect(await opened({ ...english, format: 'PDF' }, translating())).toBe(false);
      const rewriting = { viewSettings: { translationProvider: 'ai-rewrite' } };
      expect(await opened(english, translating(), rewriting)).toBe(false);
    });
  });

  test('the place where the voice stopped stays the book’s', async () => {
    const files = {
      'd/config.json': JSON.stringify({ viewSettings: { ttsLocation: 'epubcfi(/6/4!/4/2)' } }),
    };
    const { viewSettings } = await loadBookConfig(memoryFs(files), book('d'), settingsWith({}));
    expect(viewSettings?.ttsLocation).toBe('epubcfi(/6/4!/4/2)');
  });
});

describe('settings written before version 2', () => {
  const saved = (version: number, choices: object) => ({
    'settings.json': JSON.stringify({
      version,
      kosync: { deviceId: 'k' },
      replicaDeviceId: 'r',
      globalViewSettings: choices,
    }),
  });

  test('take the sentence and the player once', async () => {
    const files = saved(1, { ttsHighlightGranularity: 'word', showTTSBar: false });
    const { globalViewSettings } = await loadSettings(ctx(files) as never);
    expect(globalViewSettings.ttsHighlightGranularity).toBe('sentence');
    expect(globalViewSettings.showTTSBar).toBe(true);
  });

  test('and what the reader chooses after that is never changed again', async () => {
    const files = saved(2, { ttsHighlightGranularity: 'word', showTTSBar: false });
    const { globalViewSettings } = await loadSettings(ctx(files) as never);
    expect(globalViewSettings.ttsHighlightGranularity).toBe('word');
    expect(globalViewSettings.showTTSBar).toBe(false);
  });
});
