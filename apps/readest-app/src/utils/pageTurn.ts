import { ViewSettings } from '@/types/book';
import { FoliateView } from '@/types/view';
import { hasBackgroundTexture } from '@/styles/textures';
import { followFinger, SHADOW, sheetMatrix } from './pageSheet';

// Pages turned like a book's. Asked 16 Oct 2026: "un effet lorsque je tourne
// les pages, comme si je tournais une page d'un livre". The sheet moves as
// Google Play Books' page does (utils/pageSheet.ts). A tap sends it; a finger
// carries it, and lets it finish turning or lie back down. foliate's paginator
// is left as it is: it jumps to the other page under the sheet without its
// slide.
//
// Until 1 Jan 2027 the sheet was a photograph of the page, redrawn from a copy
// of its chapter; the copy broke its lines and pages elsewhere, and the text
// changed as the finger touched the page (« il y a un texte qui devient un
// autre »: one page in two on his own books). The sheet is now the page itself,
// as the browser has just painted it: a view transition keeps that very picture
// on the screen while the paginator moves underneath. Nothing is redrawn, so
// nothing can differ.

export interface Pt {
  x: number;
  y: number;
}
export type TurnDir = 1 | -1;

// A tap's turn; a drag let go finishes the rest of its turn in less.
const TURN_MS = 560;
const SETTLE_MS = 520;
// A drag left without news this long is let go: a touch end that never comes
// must not leave the sheet over the page.
const IDLE_RELEASE_MS = 10_000;
// The paginator jumps within this; past it, the turn goes on regardless.
const MOVE_TIMEOUT_MS = 1500;
// The screen stands still while the other page comes: a chapter still to load
// is waited for with the sheet lying flat instead.
const STILL_MS = 60;
// The sheet joins the finger, which went on while the page was being taken.
const CATCH_UP_MS = 140;

const SHEET = 'lel-sheet';
const ABOVE = 'lel-above';
const TURNING = 'lel-turning';

// The page's group is the reading area, which cuts what the sheet grows beyond
// it. What the app shows over the page (chapter title, page number, bars) is
// taken apart and stays over the sheet as it was: the page number changes once
// the page has turned, not as the finger touches it. The rest is not taken.
// `will-change`: Chrome on Android, its address bar showing, counts these from
// the top of the bar, and did not draw the page number, taken to be below the
// screen (1 Jan 2027, Chrome 145 and 149). What has a layer of its own is drawn.
const STYLES = `
html.${TURNING} { view-transition-name: none; }
html.${TURNING}::view-transition { pointer-events: none; }
html.${TURNING}::view-transition-group(*),
html.${TURNING}::view-transition-old(*),
html.${TURNING}::view-transition-new(*) { animation: none; mix-blend-mode: normal; }
html.${TURNING}::view-transition-new(.${ABOVE}) { display: none; }
html.${TURNING}::view-transition-group(.${ABOVE}) { will-change: transform; }
html.${TURNING}::view-transition-group(${SHEET}) { overflow: clip; }
html.${TURNING}::view-transition-old(${SHEET}),
html.${TURNING}::view-transition-new(${SHEET}) {
  background: var(--lel-turn-paper);
  background-blend-mode: var(--lel-turn-blend);
}
html.${TURNING}[data-turn='next']::view-transition-old(${SHEET}),
html.${TURNING}[data-turn='prev']::view-transition-new(${SHEET}) {
  transform-origin: 0 0;
  box-shadow: 0 0 var(--lel-turn-shadow) rgb(0 0 0 / 0.62);
}`;

/**
 * Whether the browser can hand over the page as it painted it: Chrome, Edge and
 * Android's WebView from 140. WebKit has view transitions too, but the page's
 * process died on them in iOS 18's web view (readest/readest#4940); there the
 * paginator's own slide is used, which moves the page itself.
 */
export const supportsBookTurn = () =>
  typeof document !== 'undefined' &&
  typeof document.startViewTransition === 'function' &&
  typeof CSS !== 'undefined' &&
  CSS.supports('view-transition-group', 'nearest');

// Paging animation on, the book turn chosen, a reflowable book read across.
const bookTurnOn = (viewSettings: ViewSettings, isFixedLayout: boolean) =>
  viewSettings.animated &&
  viewSettings.bookPageTurn &&
  !viewSettings.isEink &&
  !viewSettings.vertical &&
  !isFixedLayout &&
  supportsBookTurn();

/** A page is on its way: the finger that carries it does nothing else. */
export const pageIsTurning = () => document.documentElement.classList.contains(TURNING);

/** Whether this book's pages now turn like a book's. */
export const bookTurnActive = (
  viewSettings: ViewSettings | null | undefined,
  isFixedLayout: boolean,
) => !!viewSettings && !viewSettings.scrolled && bookTurnOn(viewSettings, isFixedLayout);

/**
 * The paginator's own swipe gives the finger to the book turn. Not tied to
 * scrolled mode, where the paginator never swipes, so that switching modes
 * needs no update.
 */
export const applyPaginatorSwipe = (
  renderer: Element,
  viewSettings: ViewSettings,
  isFixedLayout: boolean,
) => {
  if (viewSettings.disableSwipe || bookTurnOn(viewSettings, isFixedLayout)) {
    renderer.setAttribute('no-swipe', '');
  } else {
    renderer.removeAttribute('no-swipe');
  }
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
// The corner leaves at once and the page settles softly: a slow start read as a
// page that did not answer the tap (22 Nov 2026).
const easeTurn = (t: number) => 1 - (1 - t) ** 3;
const easeOut = (t: number) => 1 - (1 - t) ** 2;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

const plainTurn = (view: FoliateView, dir: TurnDir) =>
  Promise.resolve(dir > 0 ? view.next() : view.prev());

const canTurn = (view: FoliateView, dir: TurnDir) =>
  dir > 0 ? !view.renderer.atEnd : !view.renderer.atStart;

// The paginator's turn without its slide: the sheet is what moves.
const jump = (view: FoliateView, dir: TurnDir) => {
  const { renderer } = view;
  const animated = renderer.hasAttribute('animated');
  if (animated) renderer.removeAttribute('animated');
  const moving = plainTurn(view, dir);
  if (animated) renderer.setAttribute('animated', '');
  return moving;
};

// Done once the paginator shows the other page (its relocate), at the latest
// when its turn settles.
const jumpAndWait = (view: FoliateView, dir: TurnDir) =>
  new Promise<void>((resolve) => {
    const { renderer } = view;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      renderer.removeEventListener('relocate', done);
      clearTimeout(timer);
      resolve();
    };
    renderer.addEventListener('relocate', done);
    timer = setTimeout(done, MOVE_TIMEOUT_MS);
    jump(view, dir).then(done, done);
  });

/** The paper's colour: the book's own background. */
const colourOf = (view: FoliateView) => {
  const doc = view.renderer.getContents()[0]?.doc;
  const root = doc?.documentElement;
  const style = root && doc.defaultView?.getComputedStyle(root);
  const colour = style?.getPropertyValue('--theme-bg-color').trim() || style?.backgroundColor;
  return colour && colour !== 'transparent' && colour !== 'rgba(0, 0, 0, 0)' ? colour : '#ffffff';
};

/**
 * The paper under the text: its colour, and the texture that the reading area
 * may draw over it, blended as it is there. The book's own picture has neither.
 */
const paperOf = (view: FoliateView, viewer: HTMLElement) => {
  const colour = colourOf(view);
  if (!hasBackgroundTexture(document)) return { background: colour, blend: 'normal' };
  const texture = getComputedStyle(viewer, '::before');
  // What a texture of 60 % lets through is the colour, at 40 % over the blend.
  const through = `${100 - Number.parseFloat(texture.opacity) * 100}%`;
  const veil = `color-mix(in srgb, ${colour} ${through}, transparent)`;
  const image = `${texture.backgroundImage} 0 0 / ${texture.backgroundSize}`;
  return {
    background: `linear-gradient(${veil}, ${veil}), ${image} ${colour}`,
    blend: `normal, ${texture.mixBlendMode}`,
  };
};

const meets = (a: DOMRect, b: DOMRect) =>
  a.width > 0 &&
  a.height > 0 &&
  a.left < b.right &&
  a.right > b.left &&
  a.top < b.bottom &&
  a.bottom > b.top;

/** What the app shows over the page: it must not go under the sheet. */
const shownAbove = (viewer: HTMLElement) => {
  const page = viewer.getBoundingClientRect();
  const found: HTMLElement[] = [];
  const look = (el: Element) => {
    if (!(el instanceof HTMLElement) || ['SCRIPT', 'STYLE', 'TEMPLATE'].includes(el.tagName))
      return;
    if (!el.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })) {
      // `display: contents` has no box of its own, its children do.
      if (getComputedStyle(el).display === 'contents') Array.from(el.children).forEach(look);
      return;
    }
    const box = el.getBoundingClientRect();
    if (meets(box, page)) found.push(el);
    else if (!box.width || !box.height) Array.from(el.children).forEach(look);
  };
  for (let el: HTMLElement | null = viewer; el && el !== document.body; el = el.parentElement) {
    for (let s = el.previousElementSibling; s; s = s.previousElementSibling) {
      if (Number.parseInt(getComputedStyle(s).zIndex, 10) > 0) look(s);
    }
    for (let s = el.nextElementSibling; s; s = s.nextElementSibling) look(s);
  }
  return found;
};

// Names the page and what lies over it for the browser; returns what undoes it.
const dress = (view: FoliateView, page: HTMLElement, viewer: HTMLElement, dir: TurnDir) => {
  const html = document.documentElement;
  if (!document.getElementById('lel-turning-styles')) {
    const style = document.createElement('style');
    style.id = 'lel-turning-styles';
    style.textContent = STYLES;
    document.head.appendChild(style);
  }
  const above = shownAbove(viewer);
  page.style.setProperty('view-transition-name', SHEET);
  above.forEach((el, i) => {
    el.style.setProperty('view-transition-name', `${ABOVE}-${i}`);
    el.style.setProperty('view-transition-class', ABOVE);
  });
  const paper = paperOf(view, viewer);
  html.style.setProperty('--lel-turn-paper', paper.background);
  html.style.setProperty('--lel-turn-blend', paper.blend);
  html.style.setProperty('--lel-turn-shadow', `${SHADOW * page.clientWidth}px`);
  html.dataset['turn'] = dir > 0 ? 'next' : 'prev';
  html.classList.add(TURNING);
  return () => {
    html.classList.remove(TURNING);
    delete html.dataset['turn'];
    html.style.removeProperty('--lel-turn-paper');
    html.style.removeProperty('--lel-turn-blend');
    html.style.removeProperty('--lel-turn-shadow');
    for (const el of [page, ...above]) {
      el.style.removeProperty('view-transition-name');
      el.style.removeProperty('view-transition-class');
    }
  };
};

interface Sheet {
  w: number;
  /** Resolves once the sheet can move (the other page is under it); false where it cannot. */
  up: Promise<boolean>;
  /** Shows the sheet `p` of the way through its turn (0 flat, 1 gone). */
  show(p: number): void;
  /** Carries the sheet from `from` to `to`. */
  play(from: number, to: number, duration: number, ease: (t: number) => number): Promise<void>;
  /** Takes the sheet away: the page itself shows. */
  end(): Promise<void>;
}

/**
 * Lifts the page as the browser painted it. Going on, the sheet is the page
 * shown, over the next one; going back, the sheet is the page before, coming
 * down over the page shown, which stays as it was painted. The paginator jumps
 * to the other page meanwhile, and the sheet does not move before it is there.
 */
const raiseSheet = (view: FoliateView, dir: TurnDir, rtl: boolean): Sheet | null => {
  // The sheet is the book's picture, not the one of the reading area that holds
  // it. A finger does not reach an element taken by a view transition: the area
  // takes the swipes and taps that come while the page turns (4 quick swipes in
  // 6 were lost, going back).
  const page = view as unknown as HTMLElement;
  const viewer = page.parentElement;
  if (!viewer) return null;
  const { width: w, height: h } = page.getBoundingClientRect();
  if (!w || !h) return null;
  const html = document.documentElement;
  const undress = dress(view, page, viewer, dir);
  let arrived: () => void = () => {};
  const there = new Promise<void>((resolve) => (arrived = resolve));
  let transition: ViewTransition;
  try {
    transition = document.startViewTransition(async () => {
      const moving = jumpAndWait(view, dir).then(arrived, arrived);
      await Promise.race([moving, wait(STILL_MS)]);
      // Going on, the page underneath is the real one, in its own place.
      if (dir > 0) page.style.removeProperty('view-transition-name');
    });
  } catch {
    undress();
    return null;
  }
  // An animation outlives the picture it moves, and would move the next turn's
  // as well: it goes with the sheet. The browser may take the sheet away before
  // its time (the screen turned round, the app left): nothing moves from then on.
  const moves: Animation[] = [];
  let gone = false;
  const done = () => {
    gone = true;
    for (const move of moves) move.cancel();
    undress();
  };
  const finished = transition.finished.then(done, done);

  const pseudoElement = `::view-transition-${dir > 0 ? 'old' : 'new'}(${SHEET})`;
  const turn = (ps: number[], duration: number) => {
    const move = html.animate(
      ps.map((p) => ({ transform: `matrix3d(${sheetMatrix(p, w, h, rtl).join(',')})` })),
      { duration, fill: 'both', pseudoElement },
    );
    moves.push(move);
    return move;
  };
  const SCRUB = 1000;
  let held: Animation | undefined;
  const show = (p: number) => {
    // Never quite at its end, where the animation, and the turn, would be over.
    if (held && !gone) held.currentTime = clamp01(p) * SCRUB * 0.999;
  };
  const up = transition.ready.then(
    async () => {
      if (!gone) {
        held = turn(
          Array.from({ length: 41 }, (_, i) => i / 40),
          SCRUB,
        );
        held.pause();
        show(dir > 0 ? 0 : 1);
      }
      await there;
      return !gone;
    },
    // Not taken (a page hidden meanwhile): the paginator has turned all the same.
    async () => {
      await there;
      return false;
    },
  );
  return {
    w,
    up,
    show,
    play: async (from, to, duration, ease) => {
      if (gone) return;
      const steps = Array.from({ length: 31 }, (_, i) => from + (to - from) * ease(i / 30));
      await turn(steps, duration).finished.catch(() => {});
    },
    end: async () => {
      transition.skipTransition();
      await finished;
    },
  };
};

// One turn at a time.
let queue: Promise<unknown> = Promise.resolve();
let pending = 0;

const occupy = (until: Promise<unknown>) => {
  pending++;
  queue = until.then(
    () => {},
    () => {},
  );
  void queue.then(() => pending--);
};

/** Turns a page with the book effect; a plain turn where it cannot be done. */
export const turnPageLikeABook = (view: FoliateView, dir: TurnDir, rtl = false) => {
  const run = async () => {
    const sheet = canTurn(view, dir) ? raiseSheet(view, dir, rtl) : null;
    if (!sheet) {
      await plainTurn(view, dir);
      return;
    }
    if (await sheet.up) await sheet.play(dir > 0 ? 0 : 1, dir > 0 ? 1 : 0, TURN_MS, easeTurn);
    await sheet.end();
  };
  const turned = queue.then(run, run);
  occupy(turned);
  return turned;
};

/** A page turned by a finger: `move` as it drags, `release` as it lifts. */
export interface PageDrag {
  /** Where the finger is, in the reading area. */
  move(finger: Pt): void;
  /** How far the page has turned (0..1). */
  progress(): number;
  release(commit: boolean): void;
}

/**
 * Starts turning a page under a finger put down at `start` (in the reading
 * area); null where the book effect cannot be done, or while a page is still
 * turning (the gesture is then a plain swipe).
 */
export const dragPageLikeABook = (
  view: FoliateView,
  dir: TurnDir,
  start: Pt,
  rtl = false,
): PageDrag | null => {
  if (!canTurn(view, dir) || pending > 0) return null;
  const sheet = raiseSheet(view, dir, rtl);
  if (!sheet) return null;
  // The finger is the sheet's: the paginator, which reads this as the finger
  // lifts, must not snap to a page of its own as well (it turned two pages
  // at once on 22 Nov 2026 when the flag had not been put).
  view.renderer.setAttribute('no-swipe', '');
  const { w } = sheet;
  let markSettled = () => {};
  occupy(new Promise<void>((resolve) => (markSettled = resolve)));

  // In the book's own direction: x grows away from the spine.
  const along = (p: Pt) => (rtl ? w - p.x : p.x);
  const startX = along(start);
  // How far the turn has gone (0 flat, 1 gone): where it starts, where the
  // finger has it, where it shows.
  const rest = dir > 0 ? 0 : 1;
  let p = rest;
  let shown = rest;
  let released = false;
  let idle: ReturnType<typeof setTimeout> | undefined;
  // What the sheet still has to catch up once it is up, and since when.
  let lead = 0;
  let since: number | undefined;

  const follow = () => {
    if (released || since === undefined) return;
    const t = clamp01((performance.now() - since) / CATCH_UP_MS);
    shown = p - lead * (1 - easeOut(t));
    sheet.show(shown);
    if (t < 1) requestAnimationFrame(follow);
    else lead = 0;
  };
  void sheet.up.then((up) => {
    if (!up || released) return;
    lead = p - rest;
    since = performance.now();
    follow();
  });

  const settle = async (commit: boolean) => {
    const up = await sheet.up;
    const to = commit === dir > 0 ? 1 : 0;
    if (up) {
      await sheet.play(shown, to, Math.max(180, SETTLE_MS * Math.abs(to - shown)), easeOut);
    }
    // Laid back down: the paginator returns to its page under the sheet, and
    // has it painted before the sheet goes.
    if (!commit) {
      await jumpAndWait(view, -dir as TurnDir);
      if (up) await nextFrame().then(nextFrame);
    }
    await sheet.end();
    markSettled();
  };

  const drag: PageDrag = {
    move(finger) {
      if (released) return;
      const x = along(finger);
      if (dir > 0) {
        // As on the recording: the first stretch of the finger lifts the
        // sheet, then it follows, and nears the spine ahead of the finger.
        p = followFinger(clamp01((startX - x) / Math.max(startX, 0.35 * w)));
      } else {
        // The page before comes back from the spine and lies down under it.
        p = 1 - followFinger(clamp01((x - startX) / Math.max(w - startX, 0.35 * w)));
      }
      if (since !== undefined && !lead) follow();
      clearTimeout(idle);
      idle = setTimeout(() => drag.release(drag.progress() > 0.5), IDLE_RELEASE_MS);
    },
    progress: () => (dir > 0 ? p : 1 - p),
    release(commit) {
      if (released) return;
      released = true;
      clearTimeout(idle);
      void settle(commit);
    },
  };
  idle = setTimeout(() => drag.release(drag.progress() > 0.5), IDLE_RELEASE_MS);
  return drag;
};
