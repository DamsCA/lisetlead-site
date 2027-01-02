import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest';

// The handlers keep module-level state (last click time, long-hold timer,
// mouse-button state), so each test re-imports the module fresh.
const importHandlers = () => import('@/app/reader/utils/iframeEventHandlers');

function mouseEvent(overrides: Partial<MouseEvent> = {}): MouseEvent {
  return {
    button: 0,
    screenX: 100,
    screenY: 100,
    clientX: 100,
    clientY: 100,
    offsetX: 10,
    offsetY: 10,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    metaKey: false,
    target: null,
    ...overrides,
  } as unknown as MouseEvent;
}

function postedTypes(spy: ReturnType<typeof vi.spyOn>): string[] {
  return spy.mock.calls.map((call: unknown[]) => (call[0] as { type: string }).type);
}

describe('iframeEventHandlers click gestures', () => {
  let postSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    postSpy = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('double-click then drag (button held) does not post iframe-single-click (#4524)', async () => {
    const { handleClick, handleMousedown, handleMouseup } = await importHandlers();
    const doubleClickDisabled = { current: false };

    // First click of the double-click: full down/up/click cycle.
    handleMousedown('book-1', mouseEvent());
    handleMouseup('book-1', mouseEvent());
    handleClick('book-1', doubleClickDisabled, false, mouseEvent());

    // The second click begins shortly after and is HELD while the user drags
    // to extend the native word selection — so only mousedown fires, no
    // mouseup/click yet.
    vi.advanceTimersByTime(110);
    handleMousedown('book-1', mouseEvent());

    // Advancing past the double-click window fires the first click's deferred
    // single-click timer. With the button still held, it must be suppressed
    // (otherwise the page turns mid-selection).
    vi.advanceTimersByTime(260);

    expect(postedTypes(postSpy)).not.toContain('iframe-single-click');
  });

  test('a normal single click still posts iframe-single-click after the threshold', async () => {
    const { handleClick, handleMousedown, handleMouseup } = await importHandlers();
    const doubleClickDisabled = { current: false };

    handleMousedown('book-1', mouseEvent());
    handleMouseup('book-1', mouseEvent());
    handleClick('book-1', doubleClickDisabled, false, mouseEvent());

    vi.advanceTimersByTime(260);

    expect(postedTypes(postSpy)).toContain('iframe-single-click');
  });

  test('a plain double-click posts iframe-double-click and not iframe-single-click', async () => {
    const { handleClick, handleMousedown, handleMouseup } = await importHandlers();
    const doubleClickDisabled = { current: false };

    // First click.
    handleMousedown('book-1', mouseEvent());
    handleMouseup('book-1', mouseEvent());
    handleClick('book-1', doubleClickDisabled, false, mouseEvent());

    // Second click lands quickly (no drag): a complete down/up/click cycle.
    vi.advanceTimersByTime(100);
    handleMousedown('book-1', mouseEvent());
    handleMouseup('book-1', mouseEvent());
    handleClick('book-1', doubleClickDisabled, false, mouseEvent());

    vi.advanceTimersByTime(260);

    const types = postedTypes(postSpy);
    expect(types).toContain('iframe-double-click');
    expect(types).not.toContain('iframe-single-click');
  });
});

describe('single-tap opens image gallery / table zoom in reflowable books (#4584)', () => {
  let postSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    postSpy = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const postedMessages = (): Record<string, unknown>[] =>
    postSpy.mock.calls.map((c: unknown[]) => c[0] as Record<string, unknown>);

  // A single tap = a full down/up/click cycle, then advance past the
  // double-click window so the deferred single-click logic runs.
  const tap = (
    handlers: Awaited<ReturnType<typeof importHandlers>>,
    isFixedLayout: boolean,
    target: EventTarget | null,
  ) => {
    const { handleClick, handleMousedown, handleMouseup } = handlers;
    const doubleClickDisabled = { current: false };
    handleMousedown('book-1', mouseEvent());
    handleMouseup('book-1', mouseEvent());
    handleClick('book-1', doubleClickDisabled, isFixedLayout, mouseEvent({ target }));
    vi.advanceTimersByTime(260);
  };

  test('reflowable: tap on an image posts iframe-open-media (image), not iframe-single-click', async () => {
    const handlers = await importHandlers();
    const img = document.createElement('img');
    img.src = 'blob:http://localhost/abc';

    tap(handlers, false, img);

    const messages = postedMessages();
    const types = messages.map((m) => m['type']);
    expect(types).toContain('iframe-open-media');
    expect(types).not.toContain('iframe-single-click');
    const media = messages.find((m) => m['type'] === 'iframe-open-media')!;
    expect(media['elementType']).toBe('image');
    expect(media['src']).toBe(img.src);
  });

  test('reflowable: tap on a table posts iframe-open-media (table), not iframe-single-click', async () => {
    const handlers = await importHandlers();
    const table = document.createElement('table');
    const cell = document.createElement('td');
    table.appendChild(cell);

    tap(handlers, false, cell); // tap lands inside the table

    const messages = postedMessages();
    const types = messages.map((m) => m['type']);
    expect(types).toContain('iframe-open-media');
    expect(types).not.toContain('iframe-single-click');
    const media = messages.find((m) => m['type'] === 'iframe-open-media')!;
    expect(media['elementType']).toBe('table');
    expect(media['html']).toBe(table.outerHTML);
  });

  test('fixed-layout: tap on an image still posts iframe-single-click (tap turns page)', async () => {
    const handlers = await importHandlers();
    const img = document.createElement('img');
    img.src = 'blob:http://localhost/abc';

    tap(handlers, true, img);

    const types = postedMessages().map((m) => m['type']);
    expect(types).toContain('iframe-single-click');
    expect(types).not.toContain('iframe-open-media');
  });

  test('reflowable: tap on a linked image opens the viewer instead of following the link (#4757)', async () => {
    const handlers = await importHandlers();
    const anchor = document.createElement('a');
    anchor.href = 'https://example.com';
    const img = document.createElement('img');
    img.src = 'blob:http://localhost/abc';
    anchor.appendChild(img);

    tap(handlers, false, img);

    const messages = postedMessages();
    const types = messages.map((m) => m['type']);
    expect(types).toContain('iframe-open-media');
    expect(types).not.toContain('iframe-single-click');
    const media = messages.find((m) => m['type'] === 'iframe-open-media')!;
    expect(media['elementType']).toBe('image');
    expect(media['src']).toBe(img.src);
  });

  test('reflowable: tap on a footnote-link image keeps footnote behavior, not the media viewer', async () => {
    const handlers = await importHandlers();
    const anchor = document.createElement('a');
    anchor.className = 'duokan-footnote';
    anchor.href = '#note-1';
    const img = document.createElement('img');
    img.src = 'blob:http://localhost/note';
    anchor.appendChild(img);

    tap(handlers, false, img);

    const types = postedMessages().map((m) => m['type']);
    expect(types).not.toContain('iframe-open-media');
  });
});

describe('late finger positions', () => {
  const touch = (type: string, timeStamp: number) => {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    return event;
  };

  // Chrome delivers the last position of a swipe after the next one began: the
  // page leapt to where the finger had been (1 Jan 2027).
  test('a position older than the latest touch reaches nobody', async () => {
    vi.resetModules();
    const { dropLateTouchMoves } = await importHandlers();
    const doc = document.implementation.createHTMLDocument('chapter');
    const word = doc.body.appendChild(doc.createElement('p'));
    // The paginator listens first, as the chapter loads.
    const seen: number[] = [];
    doc.addEventListener('touchmove', (e) => seen.push(e.timeStamp));
    dropLateTouchMoves(doc);
    word.dispatchEvent(touch('touchstart', 100));
    word.dispatchEvent(touch('touchmove', 110));
    word.dispatchEvent(touch('touchstart', 200));
    word.dispatchEvent(touch('touchmove', 130));
    word.dispatchEvent(touch('touchmove', 200));
    word.dispatchEvent(touch('touchmove', 216));
    expect(seen).toEqual([110, 200, 216]);
  });

  test('also when the next gesture begins in another chapter', async () => {
    vi.resetModules();
    const { dropLateTouchMoves } = await importHandlers();
    const [before, after] = ['before', 'after'].map((title) => {
      const doc = document.implementation.createHTMLDocument(title);
      dropLateTouchMoves(doc);
      return doc;
    }) as [Document, Document];
    const seen: number[] = [];
    before.addEventListener('touchmove', (e) => seen.push(e.timeStamp));
    after.addEventListener('touchmove', (e) => seen.push(e.timeStamp));
    before.body.dispatchEvent(touch('touchstart', 100));
    after.body.dispatchEvent(touch('touchstart', 300));
    before.body.dispatchEvent(touch('touchmove', 180));
    after.body.dispatchEvent(touch('touchmove', 320));
    expect(seen).toEqual([320]);
  });
});

describe('a long press on a picture', () => {
  let postSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    postSpy = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
  });

  afterEach(() => {
    document.documentElement.classList.remove('lel-turning');
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const finger = (type: string, x = 300) =>
    Object.assign(new Event(type, { bubbles: true }), { touches: [{ clientX: x, clientY: 400 }] });

  const pressedPicture = async () => {
    const { addLongPressListeners } = await importHandlers();
    const doc = document.implementation.createHTMLDocument();
    const img = doc.body.appendChild(doc.createElement('img'));
    addLongPressListeners('book-1', doc);
    img.dispatchEvent(finger('touchstart'));
    return img;
  };

  test('opens it in the viewer', async () => {
    await pressedPicture();
    vi.advanceTimersByTime(600);
    expect(postedTypes(postSpy)).toEqual(['iframe-open-media']);
  });

  test('leaves it in its page when the finger moved, even told late', async () => {
    const img = await pressedPicture();
    vi.advanceTimersByTime(505);
    img.dispatchEvent(finger('touchmove', 280));
    vi.advanceTimersByTime(600);
    expect(postSpy).not.toHaveBeenCalled();
  });

  test('counts again when the phone stood still, and hears the finger first', async () => {
    const clock = performance.now.bind(performance);
    let stood = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock() + stood);
    const img = await pressedPicture();
    stood = 800;
    vi.advanceTimersByTime(560);
    expect(postSpy).not.toHaveBeenCalled();
    img.dispatchEvent(finger('touchmove', 280));
    vi.advanceTimersByTime(2000);
    expect(postSpy).not.toHaveBeenCalled();

    // The finger has not moved: it is a long press all the same.
    img.dispatchEvent(finger('touchstart'));
    stood = 1600;
    vi.advanceTimersByTime(1200);
    expect(postedTypes(postSpy)).toEqual(['iframe-open-media']);
  });

  test('leaves it in its page when the finger is turning that page', async () => {
    await pressedPicture();
    vi.advanceTimersByTime(100);
    document.documentElement.classList.add('lel-turning');
    vi.advanceTimersByTime(600);
    expect(postSpy).not.toHaveBeenCalled();
  });
});
