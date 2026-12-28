/**
 * Layout test for the AnnotationPopup component, in a real browser.
 *
 * Renders the *real* AnnotationPopup + HighlightOptions with actual
 * annotationToolButtons, DEFAULT_HIGHLIGHT_COLORS, and optional user
 * colors.  Tailwind CSS is loaded so the sizes are those of the live app.
 *
 * Measured, not compared with a picture: every tool with its name, every
 * color in reach, nothing out of the card.
 */

import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { page } from 'vitest/browser';
import type { UserHighlightColor } from '@/types/book';

// ── Tailwind / DaisyUI styles ───────────────────────────────────────────
import '@/styles/globals.css';

// ── Per-test state read by mocks ────────────────────────────────────────
let mockUserColors: UserHighlightColor[] = [];

// ── Mocks (must be before component imports) ────────────────────────────

vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: null }),
}));

vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => ({ isDarkMode: false }),
}));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string) => s,
}));

vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({
    settings: {
      globalReadSettings: {
        highlightStyle: 'highlight' as const,
        highlightStyles: {
          highlight: 'yellow',
          underline: 'red',
          squiggly: 'blue',
        },
        customHighlightColors: {} as Record<string, string>,
        get userHighlightColors() {
          return mockUserColors;
        },
        defaultHighlightLabels: {},
      },
      globalViewSettings: {
        isEink: false,
        isColorEink: false,
      },
    },
  }),
}));

vi.mock('@/hooks/useResponsiveSize', () => ({
  useResponsiveSize: (n: number) => n,
  useDefaultIconSize: () => 20,
}));

vi.mock('@/hooks/useKeyDownActions', () => ({
  useKeyDownActions: () => {},
}));

vi.mock('@/helpers/settings', () => ({
  saveSysSettings: vi.fn(),
}));

vi.mock('@/app/reader/utils/annotatorUtil', () => ({
  getHighlightColorLabel: () => undefined,
}));

// ── Real component imports ──────────────────────────────────────────────

import AnnotationPopup from '@/app/reader/components/annotator/AnnotationPopup';
import { annotationToolButtons } from '@/app/reader/components/annotator/AnnotationTools';
import { toolbarSize } from '@/app/reader/components/annotator/toolbarSize';
import { DEFAULT_ANNOTATION_TOOLBAR_ITEMS } from '@/utils/annotationToolbar';

// ── Constants ───────────────────────────────────────────────────────────

/** A 360 px phone, with the bubble's air on both sides. */
const PHONE = 335;

// Render the default-enabled tools (Share is hidden by default; users add it
// via Customize Toolbar), matching what the popup shows out of the box.
const toolButtons = annotationToolButtons
  .filter((button) => DEFAULT_ANNOTATION_TOOLBAR_ITEMS.includes(button.type))
  .map(({ label, Icon }) => ({
    tooltipText: label,
    Icon,
    onClick: vi.fn(),
  }));

const renderPopup = (userColors: UserHighlightColor[] = []) => {
  mockUserColors = userColors;
  const { width, height } = toolbarSize(toolButtons.length, true, PHONE);
  render(
    <div data-theme='dark' style={{ position: 'relative', width: PHONE, height: 400 }}>
      <AnnotationPopup
        bookKey='test'
        dir='ltr'
        isVertical={false}
        buttons={toolButtons}
        notes={[]}
        position={{ dir: 'down', point: { x: 0, y: 0 } }}
        trianglePosition={{ dir: 'down', point: { x: width / 2, y: 0 } }}
        highlightOptionsVisible
        selectedStyle='highlight'
        selectedColor='yellow'
        popupWidth={width}
        popupHeight={height}
        globalToggleAvailable
        onHighlight={vi.fn()}
        onDismiss={vi.fn()}
      />
    </div>,
  );
  const card = document.querySelector('#popup-container')!.getBoundingClientRect();
  const colors = [...document.querySelectorAll<HTMLElement>('[aria-label$=" color"]')];
  const strip = colors[0]!.closest<HTMLElement>('.overflow-x-auto')!;
  return { card, colors, strip };
};

// ── Lifecycle ───────────────────────────────────────────────────────────

beforeAll(async () => {
  await page.viewport(800, 600);
});

beforeEach(() => {
  mockUserColors = [];
});

afterEach(() => {
  cleanup();
});

// ── Tests ───────────────────────────────────────────────────────────────

describe('AnnotationPopup layout', () => {
  it('writes every name whole, on two rows of the same height', () => {
    const { card } = renderPopup();
    const tools = [...document.querySelectorAll<HTMLElement>('.selection-buttons button')];
    expect(tools).toHaveLength(8);
    for (const tool of tools) {
      const name = tool.querySelector('span')!;
      expect(name.scrollWidth, name.textContent!).toBeLessThanOrEqual(name.clientWidth);
      const box = tool.getBoundingClientRect();
      expect(box.left).toBeGreaterThanOrEqual(card.left);
      expect(box.right).toBeLessThanOrEqual(card.right);
      expect(box.bottom).toBeLessThanOrEqual(card.bottom);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(new Set(tools.map((tool) => Math.round(tool.getBoundingClientRect().top))).size).toBe(2);
  });

  it('shows the five colors in the card, without scrolling', () => {
    const { card, colors, strip } = renderPopup();
    expect(colors).toHaveLength(5);
    expect(strip.scrollWidth).toBeLessThanOrEqual(strip.clientWidth);
    expect(colors.at(-1)!.getBoundingClientRect().right).toBeLessThanOrEqual(card.right);
  });

  it('scrolls when there are more, from the first one', () => {
    const { card, colors, strip } = renderPopup(
      ['#f97316', '#06b6d4', '#ec4899', '#14b8a6', '#f43f5e', '#a855f7', '#84cc16'].map((hex) => ({
        hex,
      })),
    );
    expect(strip.scrollWidth).toBeGreaterThan(strip.clientWidth);
    expect(strip.getBoundingClientRect().right).toBeLessThanOrEqual(card.right);
    // Nothing lost before the start of the line.
    expect(colors[0]!.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      strip.getBoundingClientRect().left - 1,
    );
  });
});
