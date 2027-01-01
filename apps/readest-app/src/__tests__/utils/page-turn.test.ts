import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ViewSettings } from '@/types/book';
import { FoliateView } from '@/types/view';
import { followFinger, project, SHADOW, sheetMatrix } from '@/utils/pageSheet';
import {
  applyPaginatorSwipe,
  bookTurnActive,
  dragPageLikeABook,
  turnPageLikeABook,
} from '@/utils/pageTurn';

// The book turn: how the sheet moves (utils/pageSheet.ts), then the turn
// (utils/pageTurn.ts) against a stand-in for the browser's view transitions and
// for foliate's paginator: what picture is taken and when, what the paginator
// is asked to do, and what is left behind.

const W = 400;
const H = 800;
const STEPS = Array.from({ length: 101 }, (_, i) => i / 100);

// The sheet moves as Google Play Books' page does, measured on a recording
// (23 Nov 2026): it slides away whole towards the spine, lifting as it goes.
describe('the sheet', () => {
  const at = (p: number, x: number, y = 0.5) => {
    const shown = project(sheetMatrix(p, W, H), x * W, y * H);
    return { x: shown.x / W, y: shown.y / H };
  };
  const edge = (p: number) => at(p, 1).x;

  it('lies exactly where the page was before the turn', () => {
    const flat = sheetMatrix(0, W, H).map((v) => Math.round(v * 1e9) / 1e9 + 0);
    expect(flat).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  });

  it('slides whole, its text never squeezed', () => {
    for (const p of [0.1, 0.3, 0.6, 0.8]) {
      for (const x of [0.4, 0.6, 0.8, 1]) {
        expect(at(p, x).x - at(p, x - 0.2).x).toBeGreaterThanOrEqual(0.195);
      }
    }
  });

  it('lifts more on the spine’s side than at the free edge', () => {
    for (const p of [0.35, 0.6, 0.8]) {
      const grown = (x: number) => (at(p, x).x - at(p, x - 0.02).x) / 0.02;
      expect(grown(p + 0.02)).toBeGreaterThan(grown(1));
      expect(grown(1)).toBeGreaterThan(0.97);
      expect(grown(p + 0.02)).toBeLessThan(1.25);
    }
  });

  it('covers the page from top to bottom as far as it goes', () => {
    for (const p of STEPS) {
      for (const x of [p, (1 + p) / 2, 1]) {
        expect(at(p, x, 0).y).toBeLessThanOrEqual(1e-9);
        expect(at(p, x, 1).y).toBeGreaterThanOrEqual(1 - 1e-9);
      }
    }
  });

  it('goes from flat to gone past the spine, its shadow with it, without a jump', () => {
    let last = edge(0);
    expect(last).toBeCloseTo(1, 9);
    for (const p of STEPS.slice(1)) {
      const now = edge(p);
      expect(now).toBeLessThan(last);
      expect(last - now).toBeLessThan(0.05);
      last = now;
    }
    expect(last).toBeLessThanOrEqual(-SHADOW);
  });

  it('never turns inside out', () => {
    for (const p of STEPS) {
      const m = sheetMatrix(p, W, H);
      for (const x of [0, W]) expect(m[3]! * x + m[15]!).toBeGreaterThan(0.3);
    }
  });

  it('turns the other way for a right-to-left book', () => {
    for (const p of [0, 0.2, 0.5, 0.9, 1]) {
      for (const [x, y] of [
        [0, 0],
        [130, 300],
        [W, H],
      ] as const) {
        const ltr = project(sheetMatrix(p, W, H), x, y);
        const rtl = project(sheetMatrix(p, W, H, true), W - x, y);
        expect(rtl.x).toBeCloseTo(W - ltr.x, 6);
        expect(rtl.y).toBeCloseTo(ltr.y, 6);
      }
    }
  });

  it('follows the finger as on the recording: lifted first, then carried, ahead at the end', () => {
    expect(followFinger(0)).toBeLessThan(0.02);
    expect(followFinger(0.1)).toBeLessThan(0.06);
    expect(followFinger(0.42)).toBeCloseTo(0.35, 1);
    expect(followFinger(0.64)).toBeCloseTo(0.65, 1);
    expect(followFinger(0.9)).toBe(1);
  });
});

// ---------- The browser's stand-in ----------

const log: string[] = [];
const can = { transitions: true, nested: true, picture: true };
const pictures: string[] = [];
const names = { old: [] as string[], new: [] as string[] };
let shown = 1;

interface Move {
  pseudo: string;
  /** Where the sheet's free edge goes, in page widths. */
  edges: number[];
  currentTime: number;
  /** Every place the finger put it, one after the other. */
  places: number[];
  cancelled: boolean;
  paused: boolean;
}
const moves: Move[] = [];

const named = () =>
  Array.from(document.querySelectorAll<HTMLElement>('*'))
    .map((el) => el.style.getPropertyValue('view-transition-name'))
    .filter(Boolean);

const startViewTransition = vi.fn((update: () => Promise<void>) => {
  // The browser takes its picture of the page before it lets it change.
  pictures.push(`page ${shown}`);
  names.old = named();
  log.push('picture');
  let end = () => {};
  const finished = new Promise<void>((resolve) => (end = resolve));
  const done = Promise.resolve().then(update);
  const ready = done.then(() => {
    names.new = named();
    if (!can.picture) {
      end();
      throw new DOMException('hidden', 'InvalidStateError');
    }
    log.push('ready');
  });
  return {
    ready,
    finished,
    updateCallbackDone: done,
    skipTransition: () => {
      log.push('gone');
      end();
    },
  };
});

const animate = vi.fn((frames: { transform: string }[], options: KeyframeAnimationOptions) => {
  const edges = frames.map(({ transform }) => {
    const matrix = transform.slice('matrix3d('.length, -1).split(',').map(Number);
    return project(matrix, W, H / 2).x / W;
  });
  let finish = () => {};
  const move = {
    pseudo: options.pseudoElement!,
    edges,
    places: [] as number[],
    cancelled: false,
    paused: false,
    get currentTime() {
      return move.places.at(-1) ?? 0;
    },
    // As in the browser, this brings a cancelled animation back to life.
    set currentTime(time: number) {
      move.places.push(time);
      move.cancelled = false;
    },
    pause: () => (move.paused = true),
    cancel: () => {
      move.cancelled = true;
      finish();
    },
    // Held under a finger, it has no end of its own.
    finished: new Promise<void>((resolve) => {
      finish = resolve;
      setTimeout(() => {
        if (move.paused || move.cancelled) return;
        log.push('played');
        resolve();
      }, 5);
    }),
  };
  moves.push(move);
  return move;
});

const played = () => moves.filter((move) => !move.paused);

beforeEach(() => {
  log.length = 0;
  pictures.length = 0;
  moves.length = 0;
  shown = 1;
  Object.assign(can, { transitions: true, nested: true, picture: true });
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    get: () => (can.transitions ? startViewTransition : undefined),
  });
  Object.defineProperty(document.documentElement, 'animate', {
    configurable: true,
    value: animate,
  });
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => can.nested });
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
    setTimeout(() => cb(performance.now()), 4),
  );
});

afterEach(async () => {
  // Whatever a test left turning finishes before the next one starts.
  await vi.waitFor(() => expect(document.documentElement.className).not.toContain('lel-turning'));
  await new Promise((resolve) => setTimeout(resolve, 0));
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const box = (left: number, top: number, width: number, height: number) =>
  new DOMRect(left, top, width, height);

// A paginator that records each turn, and whether it slid or jumped.
const makeView = ({ atEnd = false, loads = 0 } = {}) => {
  const renderer = document.createElement('div');
  renderer.setAttribute('animated', '');
  Object.assign(renderer, { atStart: false, atEnd, getContents: () => [] });
  const turns: string[] = [];
  const turn = (name: string, by: number) =>
    vi.fn(async () => {
      turns.push(`${name}:${renderer.hasAttribute('animated') ? 'slide' : 'jump'}`);
      if (loads) await new Promise((resolve) => setTimeout(resolve, loads));
      shown += by;
      log.push(name);
      renderer.dispatchEvent(new CustomEvent('relocate'));
    });
  const cell = document.createElement('div');
  const viewer = document.createElement('div');
  const view = document.createElement('div');
  viewer.appendChild(view);
  cell.appendChild(viewer);
  document.body.appendChild(cell);
  for (const el of [viewer, view]) el.getBoundingClientRect = () => box(0, 0, W, H);
  Object.assign(view, { renderer, next: turn('next', 1), prev: turn('prev', -1) });
  return { view: view as unknown as FoliateView, page: view, renderer, turns, cell, viewer };
};

const over = (cell: HTMLElement, rect: DOMRect, visible = true) => {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => rect;
  el.checkVisibility = () => visible;
  cell.appendChild(el);
  return el;
};

describe('when the book turn applies', () => {
  const settings = (changed: Partial<ViewSettings> = {}) =>
    ({
      animated: true,
      bookPageTurn: true,
      isEink: false,
      vertical: false,
      scrolled: false,
      disableSwipe: false,
      ...changed,
    }) as ViewSettings;

  it('takes a paginated reflowable book read across, with paging animation', () => {
    expect(bookTurnActive(settings(), false)).toBe(true);
    expect(bookTurnActive(settings({ scrolled: true }), false)).toBe(false);
    expect(bookTurnActive(settings({ animated: false }), false)).toBe(false);
    expect(bookTurnActive(settings({ bookPageTurn: false }), false)).toBe(false);
    expect(bookTurnActive(settings({ isEink: true }), false)).toBe(false);
    expect(bookTurnActive(settings({ vertical: true }), false)).toBe(false);
    expect(bookTurnActive(settings(), true)).toBe(false);
    expect(bookTurnActive(null, false)).toBe(false);
  });

  // WebKit has view transitions without nested groups: its web view's page
  // died on them. The paginator's own slide moves the page itself there.
  it('leaves the swipe to the paginator where the browser cannot hand over the page', () => {
    for (const missing of ['transitions', 'nested'] as const) {
      Object.assign(can, { transitions: true, nested: true, [missing]: false });
      expect(bookTurnActive(settings(), false)).toBe(false);
      const renderer = document.createElement('div');
      applyPaginatorSwipe(renderer, settings(), false);
      expect(renderer.hasAttribute('no-swipe')).toBe(false);
    }
  });

  it('takes the swipe from the paginator, scrolled mode or not', () => {
    const renderer = document.createElement('div');
    applyPaginatorSwipe(renderer, settings(), false);
    expect(renderer.hasAttribute('no-swipe')).toBe(true);
    applyPaginatorSwipe(renderer, settings({ scrolled: true }), false);
    expect(renderer.hasAttribute('no-swipe')).toBe(true);
    applyPaginatorSwipe(renderer, settings({ bookPageTurn: false }), false);
    expect(renderer.hasAttribute('no-swipe')).toBe(false);
    applyPaginatorSwipe(renderer, settings({ bookPageTurn: false, disableSwipe: true }), false);
    expect(renderer.hasAttribute('no-swipe')).toBe(true);
  });
});

describe('a tap', () => {
  // « Il y a un texte qui devient un autre » (1 Jan 2027): the sheet is the page
  // as the browser painted it, taken before anything moves.
  it('carries away the very page on the screen, the next one in its place', async () => {
    const { view, renderer, turns } = makeView();
    await turnPageLikeABook(view, 1);
    expect(pictures).toEqual(['page 1']);
    expect(log.slice(0, 3)).toEqual(['picture', 'next', 'ready']);
    expect(turns).toEqual(['next:jump']);
    expect(renderer.hasAttribute('animated')).toBe(true);
    // The next page is not pictured: it is the real one that shows.
    expect(names.old).toContain('lel-sheet');
    expect(names.new).not.toContain('lel-sheet');
    const [move] = played();
    expect(move!.pseudo).toBe('::view-transition-old(lel-sheet)');
    expect(move!.edges[0]).toBeCloseTo(1, 9);
    expect(move!.edges.at(-1)).toBeLessThanOrEqual(-SHADOW);
    for (let i = 1; i < move!.edges.length; i++) {
      expect(move!.edges[i]).toBeLessThanOrEqual(move!.edges[i - 1]!);
    }
    expect(log.at(-1)).toBe('gone');
  });

  it('going back, brings the page before down over the page shown', async () => {
    const { view, turns } = makeView();
    await turnPageLikeABook(view, -1);
    expect(turns).toEqual(['prev:jump']);
    expect(names.old).toContain('lel-sheet');
    expect(names.new).toContain('lel-sheet');
    const [move] = played();
    expect(move!.pseudo).toBe('::view-transition-new(lel-sheet)');
    expect(move!.edges[0]).toBeLessThanOrEqual(-SHADOW);
    expect(move!.edges.at(-1)).toBeCloseTo(1, 9);
  });

  it('keeps the page lying still until the next one is there, a chapter to load', async () => {
    const { view } = makeView({ loads: 150 });
    const turned = turnPageLikeABook(view, 1);
    await vi.waitFor(() => expect(log).toContain('ready'));
    expect(log).not.toContain('next');
    expect(moves.map((move) => move.paused)).toEqual([true]);
    expect(moves[0]!.currentTime).toBe(0);
    await turned;
    expect(log.indexOf('next')).toBeLessThan(log.indexOf('played'));
  });

  // An animation left behind carried the next turn's page away as well: the
  // page underneath was blank, going back after going on (1 Jan 2027).
  it('leaves nothing behind, turn after turn', async () => {
    const { view, page, cell } = makeView();
    over(cell, box(0, 0, W, 30));
    for (const dir of [1, 1, -1, -1, 1] as const) {
      await turnPageLikeABook(view, dir);
      expect(moves.every((move) => move.cancelled)).toBe(true);
      expect(named()).toEqual([]);
      const html = document.documentElement;
      expect(html.className).not.toContain('lel-turning');
      expect(html.dataset['turn']).toBeUndefined();
      expect(html.getAttribute('style') ?? '').not.toContain('--lel');
      expect(page.getAttribute('style') ?? '').toBe('');
    }
    expect(shown).toBe(2);
  });

  // What the browser takes is out of a finger's reach: going back quickly, 4
  // swipes in 6 went nowhere (1 Jan 2027). The area around the book takes them.
  it('leaves the reading area around the book to the fingers', async () => {
    const { view, page, viewer } = makeView();
    const taken: string[] = [];
    startViewTransition.mockImplementationOnce((update) => {
      for (const el of [page, viewer]) {
        taken.push(el.style.getPropertyValue('view-transition-name'));
      }
      return startViewTransition.getMockImplementation()!(update);
    });
    await turnPageLikeABook(view, -1);
    expect(taken).toEqual(['lel-sheet', '']);
    expect(named()).toEqual([]);
  });

  it('keeps the chapter title and the page number over the sheet', async () => {
    const { view, cell } = makeView();
    const title = over(cell, box(0, 0, W, 30));
    const number = over(cell, box(0, H - 30, W, 30));
    const hidden = over(cell, box(0, 0, W, 60), false);
    const beside = over(cell, box(W, 0, 300, H));
    const panel = document.createElement('div');
    panel.getBoundingClientRect = () => box(0, 0, 0, 0);
    panel.checkVisibility = () => true;
    cell.appendChild(panel);
    const inside = over(panel, box(0, H - 100, W, 60));
    const during: string[] = [];
    startViewTransition.mockImplementationOnce((update) => {
      for (const el of [title, number, hidden, beside, inside]) {
        during.push(el.style.getPropertyValue('view-transition-class'));
      }
      return startViewTransition.getMockImplementation()!(update);
    });
    await turnPageLikeABook(view, 1);
    expect(during).toEqual(['lel-above', 'lel-above', '', '', 'lel-above']);
    expect(new Set(names.old).size).toBe(names.old.length);
    // Each on a layer of its own: Chrome on Android, its address bar showing, took
    // the page number to be below the screen and left it out (1 Jan 2027).
    expect(document.getElementById('lel-turning-styles')?.textContent).toMatch(
      /view-transition-group\(\.lel-above\) \{ will-change: transform; \}/,
    );
  });

  // A textured paper is drawn by the reading area, under the book: its tint
  // changed as the finger touched the page.
  it('lays the book on the same textured paper as the reading area', async () => {
    const { view, viewer } = makeView();
    const texture = document.head.appendChild(document.createElement('style'));
    texture.id = 'background-texture';
    const styleOf = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) =>
      el === viewer && pseudo === '::before'
        ? ({
            backgroundImage: 'url("https://lisetlead.com/images/paper-texture.png")',
            backgroundSize: 'cover',
            mixBlendMode: 'multiply',
            opacity: '0.6',
          } as CSSStyleDeclaration)
        : styleOf(el),
    );
    let paper = '';
    let blend = '';
    startViewTransition.mockImplementationOnce((update) => {
      paper = document.documentElement.style.getPropertyValue('--lel-turn-paper');
      blend = document.documentElement.style.getPropertyValue('--lel-turn-blend');
      return startViewTransition.getMockImplementation()!(update);
    });
    await turnPageLikeABook(view, 1);
    spy.mockRestore();
    texture.remove();
    expect(paper).toContain('url("https://lisetlead.com/images/paper-texture.png") 0 0 / cover');
    expect(paper).toMatch(/^linear-gradient\(color-mix\(in srgb, \S+ 40%, transparent\)/);
    expect(blend).toBe('normal, multiply');
  });

  // The bars lost their shadow as the finger touched the page: the turn had
  // taken the name of a colour of the app's for its own (1 Jan 2027).
  it('takes none of the names the app gives its own colours and shadows', async () => {
    const own = readFileSync(resolve(__dirname, '../../styles/identity.css'), 'utf8');
    const css = own + readFileSync(resolve(__dirname, '../../styles/globals.css'), 'utf8');
    const used = new Set(css.match(/--[\w-]+(?=\s*:)/g));
    expect(used.size).toBeGreaterThan(20);
    const put: string[] = [];
    startViewTransition.mockImplementationOnce((update) => {
      put.push(...Array.from(document.documentElement.style).filter((name) => name[0] === '-'));
      return startViewTransition.getMockImplementation()!(update);
    });
    const { view } = makeView();
    await turnPageLikeABook(view, 1);
    expect(put).toHaveLength(3);
    expect(put.filter((name) => used.has(name))).toEqual([]);
  });

  it('turns plainly where there is no page to turn to', async () => {
    const { view, turns } = makeView({ atEnd: true });
    await turnPageLikeABook(view, 1);
    expect(turns).toEqual(['next:slide']);
    expect(pictures).toEqual([]);
  });

  it('turns all the same when the browser takes no picture', async () => {
    can.picture = false;
    const { view, turns } = makeView();
    await turnPageLikeABook(view, 1);
    expect(turns).toEqual(['next:jump']);
    expect(shown).toBe(2);
    expect(moves).toEqual([]);
    expect(named()).toEqual([]);
  });
});

describe('a finger', () => {
  it('carries the page along, and the page turns when let go far enough', async () => {
    const { view, turns } = makeView();
    const drag = dragPageLikeABook(view, 1, { x: 360, y: 500 })!;
    drag.move({ x: 180, y: 500 });
    // Halfway to the spine, the sheet has gone as far as on the recording.
    expect(drag.progress()).toBeCloseTo(followFinger(0.5), 6);
    await vi.waitFor(() =>
      expect(moves[0]?.currentTime).toBeCloseTo(followFinger(0.5) * 1000 * 0.999, 3),
    );
    expect(moves[0]!.paused).toBe(true);
    drag.release(true);
    await vi.waitFor(() => expect(log).toContain('gone'));
    expect(turns).toEqual(['next:jump']);
    // From where the finger left it to gone.
    const [end] = played();
    expect(end!.edges[0]).toBeLessThan(0.75);
    expect(end!.edges.at(-1)).toBeLessThanOrEqual(-SHADOW);
    expect(shown).toBe(2);
  });

  it('touching the page changes nothing on it', async () => {
    const { view } = makeView();
    const drag = dragPageLikeABook(view, 1, { x: 360, y: 500 })!;
    await vi.waitFor(() => expect(log).toContain('ready'));
    expect(pictures).toEqual(['page 1']);
    expect(moves[0]!.currentTime).toBe(0);
    expect(moves[0]!.edges[0]).toBeCloseTo(1, 9);
    drag.release(false);
  });

  it('does not jump to a finger that went on while the page was taken', async () => {
    const { view } = makeView();
    const drag = dragPageLikeABook(view, 1, { x: 360, y: 500 })!;
    drag.move({ x: 120, y: 500 });
    await vi.waitFor(() =>
      expect(moves[0]?.currentTime).toBeCloseTo(drag.progress() * 1000 * 0.999, 3),
    );
    const { places } = moves[0]!;
    expect(places[0]).toBe(0);
    expect(places.at(-1)).toBeGreaterThan(600);
    // It joins the finger over several frames, never back.
    expect(places.length).toBeGreaterThan(4);
    for (let i = 1; i < places.length; i++) {
      expect(places[i]).toBeGreaterThanOrEqual(places[i - 1]!);
    }
    drag.release(false);
  });

  // The paginator's own swipe, still on, turned a second page as the finger
  // lifted (22 Nov 2026).
  it('keeps the paginator from turning a page of its own', () => {
    const { view, renderer } = makeView();
    const drag = dragPageLikeABook(view, 1, { x: 360, y: 500 })!;
    expect(renderer.hasAttribute('no-swipe')).toBe(true);
    drag.release(false);
  });

  it('lets the page lie back down, the paginator back on its page before it goes', async () => {
    const { view, turns } = makeView();
    const drag = dragPageLikeABook(view, 1, { x: 360, y: 500 })!;
    drag.move({ x: 340, y: 500 });
    drag.release(false);
    await vi.waitFor(() => expect(log).toContain('gone'));
    expect(turns).toEqual(['next:jump', 'prev:jump']);
    expect(played()[0]!.edges.at(-1)).toBeCloseTo(1, 9);
    expect(log.indexOf('played')).toBeLessThan(log.indexOf('prev'));
    expect(log.indexOf('prev')).toBeLessThan(log.indexOf('gone'));
    expect(shown).toBe(1);
  });

  // The screen turned round, the app left with the finger down: the browser
  // ends the transition by itself. Moving its animation again would bring it
  // back to life, on the next turn's page.
  it('moves nothing more once the browser has taken the sheet away', async () => {
    const { view, turns } = makeView();
    const drag = dragPageLikeABook(view, 1, { x: 360, y: 500 })!;
    drag.move({ x: 200, y: 500 });
    await vi.waitFor(() => expect(moves[0]?.currentTime).toBeGreaterThan(0));
    startViewTransition.mock.results.at(-1)!.value.skipTransition();
    await vi.waitFor(() => expect(moves[0]!.cancelled).toBe(true));
    drag.move({ x: 100, y: 500 });
    drag.release(false);
    await vi.waitFor(() => expect(turns).toEqual(['next:jump', 'prev:jump']));
    expect(moves.map((move) => move.cancelled)).toEqual([true]);
    expect(shown).toBe(1);
  });

  it('comes back to its page when the browser took no picture', async () => {
    can.picture = false;
    const { view, turns } = makeView();
    const drag = dragPageLikeABook(view, -1, { x: 40, y: 500 })!;
    drag.move({ x: 80, y: 500 });
    drag.release(false);
    await vi.waitFor(() => expect(turns).toEqual(['prev:jump', 'next:jump']));
    expect(shown).toBe(1);
  });

  it('waits for a page still turning: the swipe is then a plain one', async () => {
    const { view } = makeView();
    const turning = turnPageLikeABook(view, 1);
    expect(dragPageLikeABook(view, 1, { x: 360, y: 500 })).toBeNull();
    await turning;
    await new Promise((resolve) => setTimeout(resolve, 0));
    const drag = dragPageLikeABook(view, 1, { x: 360, y: 500 });
    expect(drag).not.toBeNull();
    drag!.release(true);
  });
});
