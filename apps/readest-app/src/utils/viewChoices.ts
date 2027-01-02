import { ViewSettings } from '@/types/book';

// « Une fois que j'ai utilisé, ça ne reste pas. Je suis obligé de resélectionner
// à chaque fois » (owner, 28 Dec 2026). What a reader sets while reading holds
// for every book: the last choice made, wherever it was made, is the one the
// next book opens with. Before that, a choice made in a book was also written as
// that book's own copy, and this copy hid every later choice.
//
// These belong to one book, and stay with it.
const OF_THE_BOOK: ReadonlySet<string> = new Set<keyof ViewSettings>([
  // Where the reader is in it.
  'sideBarTab',
  'sortedTOC',
  'ttsLocation',
  // How its file is made: a scan, a comic, a script, its page numbers.
  'zoomLevel',
  'contrast',
  'keepCoverSpread',
  'writingMode',
  'vertical',
  'rtl',
  'referencePageCount',
  'allowScript',
  'pdfTextMode',
  // What the reader does with this text.
  'translationEnabled',
  'ttsVoice',
  'proofreadRules',
  'isGlobal',
]);

// Rewriting a book in its own language is asked for one book, with these.
const OF_A_REWRITE: ReadonlySet<string> = new Set<keyof ViewSettings>([
  'translationProvider',
  'translateTargetLang',
  'showTranslateSource',
]);

/**
 * The settings a book opens with: its own where they belong to it, the reader's
 * last choices for all the rest. With « Appliquer à ce livre » (isGlobal false)
 * the whole set is the book's.
 *
 * @param own the book's settings, already completed with the last choices
 * @param last the reader's last choices (settings.globalViewSettings)
 * @param kept other keys this kind of book keeps for itself
 */
export const withLastChoices = (
  own: Partial<ViewSettings>,
  last: ViewSettings,
  kept: readonly string[] = [],
): ViewSettings => {
  const settings = { ...last, ...own };
  if (own.isGlobal === false) return settings;
  const rewritten = own.translationProvider === 'ai-rewrite';
  for (const [key, value] of Object.entries(last)) {
    if (value === undefined || OF_THE_BOOK.has(key) || kept.includes(key)) continue;
    if (rewritten && OF_A_REWRITE.has(key)) continue;
    (settings as unknown as Record<string, unknown>)[key] = value;
  }
  return settings;
};
