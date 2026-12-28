import { TOCItem } from '@/libs/document';
import { BookProgress } from '@/types/book';
import { FoliateView } from '@/types/view';

// Where the voice stands in its chapter: the line of the player, the chapter
// before and after, and the sleep timer's « Fin du chapitre ».

export interface VoicePlace {
  index: number;
  range: Range;
}

const chapterAt = (view: FoliateView, { index, range }: VoicePlace) =>
  view.getProgressOf?.(index, range)?.tocItem ?? null;

const sameItem = (a: TOCItem | null, b: TOCItem | null) => a === b || (!!a && a.href === b?.href);

/** Whether `to` stands in another chapter than `from`. */
export const isAnotherChapter = (view: FoliateView, from: VoicePlace, to: VoicePlace) => {
  const [before, after] = [chapterAt(view, from), chapterAt(view, to)];
  const anotherFile = from.index !== to.index;
  // Without a table of contents, each file of the book is a chapter.
  if (!before && !after) return anotherFile;
  if (sameItem(before, after)) return false;
  // Headings inside a file are parts of its chapter, unless the book is one file.
  const files = (view.book.sections ?? []).filter((s) => s.linear !== 'no').length;
  return anotherFile || files <= 3;
};

const flatten = (items: TOCItem[] = []): TOCItem[] =>
  items.flatMap((item) => [item, ...flatten(item.subitems)]);

/** Whether the page is past the start of the chapter at `href`. */
const isPastStart = (view: FoliateView, href: string, place: VoicePlace, position: number) => {
  const { index, anchor } = view.resolveNavigation(href);
  if (index !== place.index) return index < place.index;
  const doc = place.range.startContainer.ownerDocument;
  const target = doc && (anchor?.(doc) as Range | Element | number | null | undefined);
  if (!target || typeof target === 'number') return position > 0.02;
  const [node, offset] =
    'startContainer' in target ? [target.startContainer, target.startOffset] : [target, 0];
  return place.range.comparePoint(node, offset) < 0;
};

/**
 * Where « chapitre suivant » (dir 1) and « chapitre précédent » (dir -1) go: an
 * href or a file of the book, null past its ends. Back means the start of the
 * chapter being read first, as in every player.
 */
export const chapterTarget = (
  view: FoliateView,
  place: VoicePlace,
  dir: 1 | -1,
  position: number,
): string | number | null => {
  const items = flatten(view.book.toc).filter((item) => item.href);
  const current = chapterAt(view, place);
  const at = items.findIndex((item) => sameItem(item, current));
  if (at >= 0) {
    const { href } = items[at]!;
    if (dir < 0 && isPastStart(view, href, place, position)) return href;
    return items[at + dir]?.href ?? null;
  }
  if (items.length > 0 && dir > 0) return items[0]!.href;
  if (dir < 0 && position > 0.02) return place.index;
  const sections = view.book.sections ?? [];
  let next = place.index + dir;
  while (sections[next]?.linear === 'no') next += dir;
  return sections[next] ? next : null;
};

// foliate counts 1600 characters a minute (view.js, SectionProgress).
const CHARACTERS_PER_MINUTE = 1600;

export interface ChapterLine {
  /** 0 on the chapter's first page, 1 past its last. */
  position: number;
  /** The whole chapter, in minutes of reading at 1×; null when unknown. */
  minutes: number | null;
  /** A scanned PDF or a comic: each page is a file, the line is the book's. */
  wholeBook: boolean;
}

/** The line of the player: how far the page on screen is in its chapter. */
export const chapterLine = (
  view: FoliateView | null,
  progress: BookProgress | null,
  isFixedLayout = false,
): ChapterLine | null => {
  if (!view || !progress) return null;
  const clamp = (value: number) => Math.min(1, Math.max(0, value));
  if (isFixedLayout) {
    return { position: clamp(progress.fraction), minutes: null, wholeBook: true };
  }
  const size = view.book.sections?.[progress.index]?.size ?? 0;
  const left = progress.timeinfo?.section;
  if (size <= 0 || typeof left !== 'number' || !Number.isFinite(left)) return null;
  const minutes = size / CHARACTERS_PER_MINUTE;
  return { position: clamp(1 - left / minutes), minutes, wholeBook: false };
};
