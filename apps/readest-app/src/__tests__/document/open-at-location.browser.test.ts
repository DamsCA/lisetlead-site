import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openAtLocation } from '@/app/reader/utils/openAtLocation';
import { DocumentLoader } from '@/libs/document';
import type { FoliateView } from '@/types/view';

// A book left on its cover opened again without a page number and without a voice: foliate finds a
// saved place by the outline of its words, and a cover has none.
const open = async (name: string) => {
  const url = new URL(`../fixtures/data/${name}`, import.meta.url).href;
  const file = new File([await (await fetch(url)).arrayBuffer()], name, {
    type: 'application/epub+zip',
  });
  const { book } = await new DocumentLoader(file).open();
  const view = document.createElement('foliate-view') as FoliateView;
  Object.assign(view.style, { position: 'absolute', inset: '0', width: '800px', height: '600px' });
  document.body.append(view);
  await view.open(book);
  return view;
};

describe('opening a book where the reader left it', () => {
  beforeAll(async () => {
    await import('foliate-js/view.js');
  }, 30000);

  afterEach(() => {
    for (const view of document.querySelectorAll('foliate-view')) {
      (view as FoliateView).close();
      view.remove();
    }
  });

  const leaveOn = async (name: string, turns: number) => {
    const view = await open(name);
    await view.goToFraction(0);
    for (let i = 0; i < turns; i++) await view.next();
    const { cfi } = view.lastLocation!;
    view.close();
    view.remove();
    return cfi!;
  };

  it('says which page it is, even on a cover', async () => {
    const cover = await leaveOn('repro-4379.epub', 0);

    const silent = await open('repro-4379.epub');
    await silent.init({ lastLocation: cover });
    expect(silent.lastLocation?.cfi, 'foliate alone still says nothing').toBeUndefined();

    const view = await open('repro-4379.epub');
    await openAtLocation(view, cover);
    expect(view.lastLocation?.cfi).toBe(cover);
  });

  it('opens on the same words as before', async () => {
    const place = await leaveOn('sample-alice.epub', 6);
    const view = await open('sample-alice.epub');
    await openAtLocation(view, place);
    expect(view.lastLocation?.cfi).toBe(place);
  });
});
