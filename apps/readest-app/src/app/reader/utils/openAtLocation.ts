import type { FoliateView } from '@/types/view';

/** Around the first thing that has an outline on the page, from where the place begins. */
const outlineAround = (place: Range): Range => {
  const start = place.startContainer;
  const child = start.childNodes[place.startOffset];
  let element = [child, start].find((node) => node?.nodeType === Node.ELEMENT_NODE) as
    | Element
    | null
    | undefined;
  element ??= start.parentElement;
  while (element && !element.getClientRects().length) element = element.parentElement;
  if (!element) return place;
  const around = element.ownerDocument.createRange();
  around.selectNode(element);
  return around;
};

/**
 * Opens the book where the reader left it.
 *
 * Foliate finds a saved place by the outline of its words, and a cover has none: the book opens
 * without ever saying where it is, and the page number, the voice and the next saved place all wait
 * until the page is turned. The picture itself has an outline.
 */
export const openAtLocation = async (view: FoliateView, location: string) => {
  await view.init({ lastLocation: location });
  if (view.lastLocation) return;
  const place = view.resolveNavigation(location);
  if (!place) return;
  const { index, anchor } = place;
  await view.renderer.goTo({
    index,
    anchor: anchor ? (doc) => outlineAround(anchor(doc)) : 0,
  });
};
