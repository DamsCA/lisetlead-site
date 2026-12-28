import { Overlayer } from 'foliate-js/overlayer.js';

interface MarkRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Draw = (rects: Iterable<MarkRect>, options?: { color?: string }) => SVGGElement;

const SVG = 'http://www.w3.org/2000/svg';
const GOLD = '#e8c06a';

/** The words a search found, on the page: the gold of the app, soft enough to read
 * through. foliate framed them in hard red. */
export const drawFoundMark: Draw = (rects) => {
  const g = document.createElementNS(SVG, 'g');
  g.setAttribute('fill', GOLD);
  g.setAttribute('fill-opacity', '0.38');
  g.setAttribute('stroke', GOLD);
  g.setAttribute('stroke-width', '1.5');
  for (const { left, top, width, height } of rects) {
    const el = document.createElementNS(SVG, 'rect');
    el.setAttribute('x', String(left - 3));
    el.setAttribute('y', String(top - 1));
    el.setAttribute('width', String(width + 6));
    el.setAttribute('height', String(height + 2));
    el.setAttribute('rx', '6');
    g.append(el);
  }
  return g;
};

/** foliate asks for an outline without a colour for a search, with one for a style
 * the reader chose: only the first is redrawn. A black and white screen keeps it. */
export const installFoundMark = () => {
  const layer = Overlayer as unknown as { outline: Draw & { gold?: boolean } };
  if (layer.outline.gold) return;
  const outline = layer.outline;
  const draw: Draw & { gold?: boolean } = (rects, options) =>
    options?.color
      ? outline.call(Overlayer, rects, options)
      : document.documentElement.getAttribute('data-eink') === 'true'
        ? outline.call(Overlayer, rects, { ...options, color: 'black' })
        : drawFoundMark(rects);
  draw.gold = true;
  layer.outline = draw;
};
