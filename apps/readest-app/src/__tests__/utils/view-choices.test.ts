import { describe, expect, it } from 'vitest';
import { withLastChoices } from '@/utils/viewChoices';
import { ViewSettings } from '@/types/book';

const last = {
  scrolled: true,
  defaultFontSize: 20,
  ttsRate: 1.3,
  ttsSleepTimer: 25,
  showTTSBar: true,
  translationEnabled: false,
  translationProvider: 'google',
  translateTargetLang: 'fr',
  writingMode: 'auto',
  overrideColor: true,
} as unknown as ViewSettings;

// « Une fois que j'ai utilisé, ça ne reste pas. Je suis obligé de resélectionner
// à chaque fois » (owner, 28 Dec 2026).
describe('a choice made in a book', () => {
  it('is there in the next one, whatever that book had kept of its own', () => {
    const own = { scrolled: false, defaultFontSize: 16, ttsRate: 1 } as Partial<ViewSettings>;
    const settings = withLastChoices(own, last);
    expect(settings.scrolled).toBe(true);
    expect(settings.defaultFontSize).toBe(20);
    expect(settings.ttsRate).toBe(1.3);
    expect(settings.ttsSleepTimer).toBe(25);
  });

  it('leaves the book what belongs to it', () => {
    const own = {
      ttsLocation: 'epubcfi(/6/4!/4/2)',
      translationEnabled: true,
      writingMode: 'vertical-rl',
    } as Partial<ViewSettings>;
    const settings = withLastChoices(own, last);
    expect(settings.ttsLocation).toBe('epubcfi(/6/4!/4/2)');
    expect(settings.translationEnabled).toBe(true);
    expect(settings.writingMode).toBe('vertical-rl');
  });

  it('is not imposed on a book the reader set apart', () => {
    const own = { isGlobal: false, defaultFontSize: 30, scrolled: false } as Partial<ViewSettings>;
    const settings = withLastChoices(own, last);
    expect(settings.defaultFontSize).toBe(30);
    expect(settings.scrolled).toBe(false);
  });

  it('keeps what the book’s format needs, and the translator of a rewrite', () => {
    const own = {
      overrideColor: false,
      translationEnabled: true,
      translationProvider: 'ai-rewrite',
      translateTargetLang: 'en',
    } as Partial<ViewSettings>;
    const settings = withLastChoices(own, last, ['overrideColor']);
    expect(settings.overrideColor).toBe(false);
    expect(settings.translationProvider).toBe('ai-rewrite');
    expect(settings.translateTargetLang).toBe('en');
  });

  it('does not touch the settings it reads', () => {
    const own = { scrolled: false } as Partial<ViewSettings>;
    withLastChoices(own, last);
    expect(own).toEqual({ scrolled: false });
    expect(last.scrolled).toBe(true);
  });
});
