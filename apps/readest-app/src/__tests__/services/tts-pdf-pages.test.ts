import { describe, expect, it, vi } from 'vitest';
import { pdfPagesLanguage, separatePdfLines } from '@/services/tts/pdfPages';

// A page as foliate-js/pdf.js builds it: one span per run of text, a <br> at
// the end of each line, and nothing between the two.
const page = (html: string) => {
  const doc = document.implementation.createHTMLDocument('');
  doc.body.innerHTML = `<div id="canvas"></div><div class="textLayer">${html}</div>`;
  return doc;
};
const text = (doc: Document) => doc.querySelector('.textLayer')!.textContent;

describe('separatePdfLines', () => {
  it('puts a space between two lines, once', () => {
    const doc = page('<span>Voici la</span><br><span>deuxième.</span><br><span>Fin</span>');
    separatePdfLines(doc);
    separatePdfLines(doc);
    expect(text(doc)).toBe('Voici la deuxième. Fin');
  });

  it('finds the end of a line that closes a marked block', () => {
    const doc = page(
      '<span class="markedContent"><span>Un titre</span></span>' +
        '<span class="markedContent"><br><span>Le texte</span></span>',
    );
    separatePdfLines(doc);
    expect(text(doc)).toBe('Un titre Le texte');
  });

  it('leaves a word cut by a hyphen in one piece', () => {
    const doc = page('<span>l’infor-</span><br><span>mation</span>');
    separatePdfLines(doc);
    expect(text(doc)).toBe('l’infor-mation');
  });

  it('keeps the ranges held on the lines, and leaves other documents alone', () => {
    const doc = page('<span>Voici la</span><br><span>deuxième</span>');
    const range = doc.createRange();
    range.selectNodeContents(doc.querySelector('span')!.firstChild!);
    separatePdfLines(doc);
    expect(range.toString()).toBe('Voici la');

    const chapter = document.implementation.createHTMLDocument('');
    chapter.body.innerHTML = '<p>Un vers<br>puis un autre</p>';
    separatePdfLines(chapter);
    expect(chapter.body.textContent).toBe('Un verspuis un autre');
  });
});

describe('pdfPagesLanguage', () => {
  const section = (html: string) => ({ createDocument: vi.fn(async () => page(html)) });
  const title = section('<span>Mon rapport</span><br><span>2026</span>');
  const french = section(
    '<span>Ceci est la première page du document et elle est pour vous.</span><br>' +
      '<span>Le texte dit que la voix ne doit pas se tromper dans une langue</span><br>' +
      '<span>qui est la nôtre, sur les pages et dans les titres.</span>',
  );
  const english = section(
    '<span>This is the first page of the document, and it is for you.</span><br>' +
      '<span>The text says that the voice is not to be wrong with the language</span><br>' +
      '<span>of the book, which is what they have on this page.</span>',
  );

  it('reads it from the text, past a page that says too little', async () => {
    expect(await pdfPagesLanguage([title, french], 0)).toBe('fr');
    expect(await pdfPagesLanguage([title, english], 0)).toBe('en');
  });

  it('starts at the page being read, and stops as soon as it knows', async () => {
    const after = section('<span>La suite</span>');
    expect(await pdfPagesLanguage([english, french, after], 1)).toBe('fr');
    expect(after.createDocument).not.toHaveBeenCalled();
  });

  it('says nothing of a book without text', async () => {
    expect(await pdfPagesLanguage([section(''), section('')], 0)).toBe('');
    expect(await pdfPagesLanguage(undefined, 0)).toBe('');
  });
});
