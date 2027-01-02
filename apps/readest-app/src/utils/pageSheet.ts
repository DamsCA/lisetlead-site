// How the sheet moves when a page is turned (utils/pageTurn.ts), shown on
// 23 Nov 2026 a recording of Google Play Books: « c'est tellement plus
// satisfaisant que le nôtre ». A sheet rolled round a cylinder, then an arch
// closing into a loop, had both read as paper rolling up (« la façon dont ça
// s'enroule, c'est bizarre »).
//
// So it moves as measured, frame by frame, on that recording: it slides away
// whole towards the spine, its text never squeezed, lifting towards the reader
// as it goes, more on the spine's side than at the free edge, seen from an eye
// above the spine's side; at the end it goes faster than the finger. It is a
// plane seen in perspective: one matrix says it all, which the browser applies
// to the page's own picture.

// Where the eye is, across the page from the spine (in page widths): measured
// on the recording, the sheet grows round a point near the spine.
export const EYE_X = 0.083;
// How much of that growth shows in height. The recorded page had dark margins
// round it to grow into; this one fills the screen, and its top lines, grown
// whole, ran into the chapter title above them.
const GROWTH_IN_HEIGHT = 0.4;
/** The sheet's soft shadow on the page underneath, in page widths. */
export const SHADOW = 0.11;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * How far the sheet has slid towards the spine, in page widths, `p` of the way
 * through its turn (0 lying flat, 1 gone): past the spine at the end, its
 * shadow with it.
 */
export const slideAt = (p: number) => clamp01(p) + SHADOW * smooth(0.8, 1, p);

/**
 * How far towards the eye the sheet has risen (0: on the page, 1: at the eye)
 * on the spine's side and at its free edge.
 */
export const liftAt = (p: number) => {
  const q = clamp01(p);
  const spine = 0.12 * (1 - Math.exp(-q / 0.2));
  const edge = Math.min(0.85 * spine, 0.012 + 0.05 * q + 0.3 * q ** 4);
  return { spine, edge };
};

/**
 * The sheet `p` of the way through its turn, as a CSS `matrix3d` for a page of
 * `w` by `h` pixels (transform origin: its top left corner). The spine is on
 * the left, on the right in a right-to-left book.
 */
export const sheetMatrix = (p: number, w: number, h: number, rtl = false) => {
  const slide = slideAt(p);
  const { spine, edge } = liftAt(p);
  const slope = (edge - spine) / Math.max(1 - clamp01(p), 0.3);
  // 1 - lift, which divides: at the page's left side, and its change per pixel.
  const c = 1 - spine + slope * slide;
  const d = -slope / w;
  const tall = 1 - (1 - GROWTH_IN_HEIGHT) * edge;
  let across = 1 - EYE_X * slope;
  let x0 = w * (EYE_X * c - slide - EYE_X);
  let lean = (-h * slope) / (2 * w);
  let y0 = (h / 2) * (c - tall);
  let c0 = c;
  let d0 = d;
  if (rtl) {
    // The same turn seen in a mirror.
    [across, x0, lean, y0, c0, d0] = [
      across - w * d,
      w * (w * d + c) - (w * across + x0),
      -lean,
      w * lean + y0,
      w * d + c,
      -d,
    ];
  }
  return [across, lean, 0, d0, 0, tall, 0, 0, 0, 0, c0, 0, x0, y0, 0, c0].map((v) => v / c0);
};

/** Where the point (x, y) of the page shows on the screen. */
export const project = (matrix: number[], x: number, y: number) => {
  const [a1, b1, , d1, a2, b2, , d2, , , , , a4, b4, , d4] = matrix as [
    number,
    number,
    ...number[],
  ];
  const w = d1! * x + d2! * y + d4!;
  return { x: (a1 * x + a2! * y + a4!) / w, y: (b1 * x + b2! * y + b4!) / w };
};

/**
 * How far the sheet has gone (0..1) when the finger has gone `t` of the way to
 * the spine. Fitted to Google Play Books: the first stretch lifts the sheet
 * more than it moves it, then it follows, a little ahead of the finger.
 */
export const followFinger = (t: number) => {
  const a = t - 0.15;
  return clamp01((Math.sqrt(a * a + 0.004) + a) / 1.5);
};
