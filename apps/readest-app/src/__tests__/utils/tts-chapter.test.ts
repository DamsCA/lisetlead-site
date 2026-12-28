import { describe, expect, it } from 'vitest';
import { TOCItem } from '@/libs/document';
import { BookProgress } from '@/types/book';
import { FoliateView } from '@/types/view';
import { chapterLine, chapterTarget, isAnotherChapter } from '@/utils/ttsChapter';

const doc = new DOMParser().parseFromString(
  '<html><body><h1 id="a">A</h1><p>one</p><h2 id="b">B</h2><p>two</p></body></html>',
  'text/html',
);
const rangeOf = (selector: string, nth = 0) => {
  const range = doc.createRange();
  range.selectNodeContents(doc.querySelectorAll(selector)[nth]!);
  return range;
};

const item = (href: string) => ({ id: 0, label: href, href, index: 0 }) as TOCItem;
const TOC = [item('cover'), item('one'), item('two'), item('three')];

/** A book whose table of contents names one item per file, plus « two » inside file 2. */
const viewWith = (
  chapterOf: (index: number, range: Range) => TOCItem | null,
  { toc = TOC, files = 6 }: { toc?: TOCItem[]; files?: number } = {},
) =>
  ({
    book: {
      toc,
      sections: Array.from({ length: files }, (_, i) => ({
        linear: 'yes',
        size: 16_000 * (i + 1),
      })),
    },
    getProgressOf: (index: number, range: Range) => ({ tocItem: chapterOf(index, range) }),
    resolveNavigation: (href: string) => {
      const index = TOC.findIndex((i) => i.href === href);
      return { index, anchor: () => rangeOf('h1') };
    },
  }) as unknown as FoliateView;

const at = (index: number, selector = 'p', nth = 0) => ({ index, range: rangeOf(selector, nth) });

describe('the end of a chapter', () => {
  const byFile = viewWith((index) => TOC[index] ?? null);

  it('is where the table of contents names another one, in another file', () => {
    expect(isAnotherChapter(byFile, at(1), at(2))).toBe(true);
    expect(isAnotherChapter(byFile, at(1), at(1, 'p', 1))).toBe(false);
  });

  it('is not between two files of the same chapter', () => {
    const cut = viewWith((index) => TOC[index < 3 ? 1 : 2]!);
    expect(isAnotherChapter(cut, at(1), at(2))).toBe(false);
    expect(isAnotherChapter(cut, at(2), at(3))).toBe(true);
  });

  it('is not a heading inside a chapter, unless the whole book is one file', () => {
    const byHeading = (_: number, range: Range) =>
      range.startContainer.textContent === 'one' ? TOC[1]! : TOC[2]!;
    expect(isAnotherChapter(viewWith(byHeading), at(1), at(1, 'p', 1))).toBe(false);
    expect(isAnotherChapter(viewWith(byHeading, { files: 1 }), at(0), at(0, 'p', 1))).toBe(true);
  });

  it('is each file’s end when the book has no table of contents', () => {
    const bare = viewWith(() => null, { toc: [] });
    expect(isAnotherChapter(bare, at(1), at(2))).toBe(true);
    expect(isAnotherChapter(bare, at(1), at(1, 'p', 1))).toBe(false);
  });
});

describe('the chapter before and after', () => {
  const byFile = viewWith((index) => TOC[index] ?? null);

  it('goes to the next one, and none past the last', () => {
    expect(chapterTarget(byFile, at(1), 1, 0.4)).toBe('two');
    expect(chapterTarget(byFile, at(3), 1, 0.4)).toBeNull();
  });

  it('goes back to the start of the chapter first, then to the one before', () => {
    expect(chapterTarget(byFile, at(2), -1, 0.4)).toBe('two');
    const heading = doc.createRange();
    heading.setStart(doc.body, 0);
    heading.setEnd(doc.body, 1);
    expect(chapterTarget(byFile, { index: 2, range: heading }, -1, 0)).toBe('one');
  });

  it('goes file by file in a book without a table of contents', () => {
    const bare = viewWith(() => null, { toc: [] });
    expect(chapterTarget(bare, at(2), 1, 0.4)).toBe(3);
    expect(chapterTarget(bare, at(2), -1, 0.4)).toBe(2);
    expect(chapterTarget(bare, at(2), -1, 0)).toBe(1);
    expect(chapterTarget(bare, at(0), -1, 0)).toBeNull();
  });
});

describe('the player’s line', () => {
  const view = viewWith((index) => TOC[index] ?? null);
  const progress = (section: number, index = 1) =>
    ({ index, fraction: 0.42, timeinfo: { section, total: 300 } }) as unknown as BookProgress;

  it('says how far the page is in its chapter', () => {
    // 32,000 characters: 20 minutes, 15 of them left.
    expect(chapterLine(view, progress(15))).toEqual({
      position: 0.25,
      minutes: 20,
      wholeBook: false,
    });
  });

  it('is the book’s for scanned pages, and none before the first page', () => {
    expect(chapterLine(view, progress(15), true)).toEqual({
      position: 0.42,
      minutes: null,
      wholeBook: true,
    });
    expect(chapterLine(view, null)).toBeNull();
    expect(chapterLine(null, progress(15))).toBeNull();
  });
});
