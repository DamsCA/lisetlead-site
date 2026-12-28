import { afterEach, describe, expect, test, vi } from 'vitest';
import { Overlayer } from 'foliate-js/overlayer.js';
import { installFoundMark } from '@/app/reader/utils/foundMark';

const rects = [{ left: 40, top: 100, width: 60, height: 20 }] as unknown as DOMRect[];
const outline = Overlayer.outline;

afterEach(() => {
  Overlayer.outline = outline;
  document.documentElement.removeAttribute('data-eink');
});

describe('the mark on the words a search found', () => {
  test('is the gold of the app, not a red frame', () => {
    installFoundMark();
    const mark = Overlayer.outline(rects);
    expect(mark.getAttribute('fill')).toBe('#e8c06a');
    expect(mark.outerHTML).not.toContain('red');
    expect(mark.querySelectorAll('rect')).toHaveLength(1);
  });

  test('leaves alone the colour a reader chose for the voice', () => {
    installFoundMark();
    expect(Overlayer.outline(rects, { color: '#12ab34' }).getAttribute('stroke')).toBe('#12ab34');
  });

  test('is a black frame on an e-ink screen', () => {
    document.documentElement.setAttribute('data-eink', 'true');
    installFoundMark();
    expect(Overlayer.outline(rects).getAttribute('stroke')).toBe('black');
  });

  test('is put in place once, however many books are opened', () => {
    const spy = vi.fn(outline);
    Overlayer.outline = spy as unknown as typeof outline;
    installFoundMark();
    const once = Overlayer.outline;
    installFoundMark();
    expect(Overlayer.outline).toBe(once);
  });
});
