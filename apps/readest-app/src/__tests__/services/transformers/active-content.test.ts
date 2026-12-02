import { describe, it, expect } from 'vitest';
import { isActivePageType, stripActiveContent } from '@/services/transformers/activeContent';

// Audit of 2 Dec 2026: a book's SVG page ran its script as lisetlead.com.

describe('stripActiveContent', () => {
  it('takes scripts, handlers and javascript: links out of an SVG page, keeps the drawing', () => {
    const svg = `<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="x.xsl"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="steal()">
  <script>steal(localStorage.token)</script>
  <a xlink:href="javascript:steal()"><text>Lien</text></a>
  <foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><iframe src="https://evil"/><p onclick="x()">Texte</p></div></foreignObject>
  <image xlink:href="cover.jpg" width="10" height="10"/>
</svg>`;
    const out = stripActiveContent(svg, 'image/svg+xml');
    expect(out).not.toMatch(/script|onload|onclick|javascript:|iframe|xml-stylesheet/i);
    expect(out).toContain('cover.jpg');
    expect(out).toContain('Texte');
    expect(out).toContain('Lien');
  });

  it('answers nothing for a page that is not well-formed', () => {
    expect(stripActiveContent('<svg><script>', 'image/svg+xml')).toBe('');
  });

  it('applies to SVG and XML pages, not to XHTML (the sanitizer does those)', () => {
    expect(isActivePageType('image/svg+xml')).toBe(true);
    expect(isActivePageType('application/xml')).toBe(true);
    expect(isActivePageType('application/xhtml+xml')).toBe(false);
    expect(isActivePageType('text/css')).toBe(false);
  });
});
