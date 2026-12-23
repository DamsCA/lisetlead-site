import { detectLanguage } from '@/libs/pdfText/language';

// What the voice needs to know of a PDF read as its original pages, and that
// the pages themselves do not say (in text mode, libs/pdfText rebuilds it all).

/**
 * A space at the end of every line. Nothing separates the lines of a page but
 * breaks, which the voice skips (createTTSNodeFilter): it read the last word of
 * a line and the first of the next as one ("la" + "deuxième" gave "ladeuxième").
 * A word cut by a hyphen is left in one piece.
 */
export const separatePdfLines = (doc: Document) => {
  const layer = doc.querySelector('.textLayer');
  if (!layer) return;
  const walker = doc.createTreeWalker(layer, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let line: Text | null = null;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) line = node as Text;
    // appendData, not `data +=`: the ranges held on the line stay in place.
    else if (node.nodeName === 'BR' && line && !/[\s\-\u00ad\u2010]$/.test(line.data))
      line.appendData(' ');
  }
};

// The pages looked at before giving up: a title page says too little to tell.
const LANGUAGE_PAGES = 6;

/**
 * The language of the pages from `index` on, read from their text; '' when
 * unclear. The page's frame is marked English whatever it holds
 * (foliate-js/pdf.js), and so is a book that declares no language, as most PDFs:
 * a French one went to an English voice, or to none on a device without one.
 */
export async function pdfPagesLanguage(
  sections: Array<{ createDocument?: () => Promise<Document> }> | undefined,
  index: number,
): Promise<string> {
  let text = '';
  for (const section of sections?.slice(index, index + LANGUAGE_PAGES) ?? []) {
    const doc = await section.createDocument?.();
    if (!doc) continue;
    separatePdfLines(doc);
    text += ` ${doc.querySelector('.textLayer')?.textContent ?? ''}`;
    const language = detectLanguage(text);
    if (language) return language;
  }
  return '';
}
