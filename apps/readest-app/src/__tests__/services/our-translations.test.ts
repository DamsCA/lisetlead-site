import { describe, it, expect, vi, beforeEach } from 'vitest';

// The reader takes « It Works »'s French from our table (« Ça marche »'s words)
// before any translator, whatever the page did to spaces and quotes, and only
// for French.

vi.mock('@/services/environment', () => ({ getAPIBaseUrl: () => '/api' }));
vi.mock('@/services/tts/ourBooks', () => ({
  hasOurTranslation: async (hash: string) => hash === 'itworks',
}));

const fetchMock = vi.fn(async () => ({
  ok: true,
  json: async () => ({
    lang: 'fr',
    pairs: [
      ['Publisher’s Note', 'Note de l’éditeur '],
      [
        '"If you know what you want, you can have it."',
        'Si vous savez ce que vous voulez, vous pouvez l’avoir.',
      ],
    ],
  }),
}));
vi.stubGlobal('fetch', fetchMock);

describe('ourTranslations', () => {
  beforeEach(async () => {
    const m = await import('@/services/translators/ourTranslations');
    m.resetOurTranslations();
    fetchMock.mockClear();
  });

  it('finds a paragraph whatever its spacing and quotes, as it is', async () => {
    const m = await import('@/services/translators/ourTranslations');
    expect(await m.loadOurTranslation('itworks', 'token')).toBe(true);
    await m.ourTranslationsReady();
    expect(m.ourTranslationOf('Publisher’s  Note', 'fr')).toBe('Note de l’éditeur ');
    expect(m.ourTranslationOf('“If you know what you want, you can have it.”', 'fr-FR')).toBe(
      'Si vous savez ce que vous voulez, vous pouvez l’avoir.',
    );
    expect(m.ourTranslationOf('Publisher’s Note', 'de')).toBeUndefined();
    expect(m.ourTranslationOf('Another paragraph', 'fr')).toBeUndefined();
  });

  it('asks the site once per book, and never for a book without our translation', async () => {
    const m = await import('@/services/translators/ourTranslations');
    await Promise.all([m.loadOurTranslation('itworks', 't'), m.loadOurTranslation('itworks', 't')]);
    expect(await m.loadOurTranslation('autre', 't')).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0]).toEqual([
      '/api/fishaudio/traduction?livre=itworks',
      { headers: { Authorization: 'Bearer t' } },
    ]);
  });

  it('waits for a token before asking', async () => {
    const m = await import('@/services/translators/ourTranslations');
    expect(await m.loadOurTranslation('itworks', null)).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await m.loadOurTranslation('itworks', 't')).toBe(true);
  });
});
