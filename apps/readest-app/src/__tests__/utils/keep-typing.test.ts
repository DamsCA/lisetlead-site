import { afterEach, describe, expect, test } from 'vitest';
import { keepTyping } from '@/app/reader/utils/keepTyping';

afterEach(() => {
  document.body.innerHTML = '';
});

/** A page of the book, and a sentence the voice comes to. */
const openPage = () => {
  const frame = document.createElement('iframe');
  document.body.append(frame);
  const page = frame.contentDocument!;
  const sentence = page.createElement('p');
  sentence.tabIndex = -1;
  page.body.append(sentence);
  keepTyping(page);
  return { page, sentence };
};

describe('a page the voice reads', () => {
  test('does not take the keyboard from a note being written', () => {
    const { page, sentence } = openPage();
    const note = document.createElement('textarea');
    document.body.append(note);
    note.focus();
    sentence.focus({ preventScroll: true });
    expect(document.activeElement).toBe(note);
    expect(page.activeElement).not.toBe(sentence);
  });

  test('nor from a button of an open sheet', () => {
    const { page, sentence } = openPage();
    document.body.insertAdjacentHTML('beforeend', '<dialog open><button>+ 5 min</button></dialog>');
    const button = document.querySelector('button')!;
    button.focus();
    sentence.focus();
    expect(document.activeElement).toBe(button);
    expect(page.activeElement).not.toBe(sentence);
  });

  test('has it the rest of the time, for a screen reader', () => {
    const { page, sentence } = openPage();
    sentence.focus();
    expect(page.activeElement).toBe(sentence);
  });
});
