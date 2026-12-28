import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService: null }) }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string, o?: Record<string, string>) =>
    s.replace(/\{\{(\w+)\}\}/g, (_, key) => o?.[key] ?? ''),
}));
vi.mock('@/hooks/useKeyDownActions', () => ({ useKeyDownActions: () => {} }));
vi.mock('@/helpers/settings', () => ({ saveSysSettings: vi.fn() }));
vi.mock('@/store/themeStore', () => ({ useThemeStore: () => ({ isDarkMode: false }) }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({
    settings: {
      globalReadSettings: {
        highlightStyle: 'highlight',
        highlightStyles: { highlight: 'yellow', underline: 'red', squiggly: 'blue' },
        customHighlightColors: { yellow: '#fc0', red: '#f00', blue: '#00f' },
        userHighlightColors: [{ hex: '#123456' }],
        defaultHighlightLabels: {},
      },
      globalViewSettings: { isEink: false, isColorEink: false },
    },
  }),
}));

// jsdom has none; the bubble only uses it to follow its own height.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

import AnnotationPopup from '@/app/reader/components/annotator/AnnotationPopup';
import {
  TOOL_HEIGHT,
  toolbarSize,
  toolColumns,
} from '@/app/reader/components/annotator/toolbarSize';

const NAMES = ['Copy', 'Highlight', 'Annotate', 'Search', 'Dictionary', 'Translate', 'Speak'];

const show = (withStyles: boolean) => {
  const onClick = vi.fn();
  const onHighlight = vi.fn();
  const size = toolbarSize(NAMES.length, withStyles, 370);
  render(
    <AnnotationPopup
      bookKey='test'
      dir='ltr'
      isVertical={false}
      buttons={NAMES.map((tooltipText) => ({ tooltipText, Icon: () => <svg />, onClick }))}
      notes={[]}
      position={{ dir: 'down', point: { x: 10, y: 10 } }}
      trianglePosition={{ dir: 'down', point: { x: 150, y: 10 } }}
      highlightOptionsVisible={withStyles}
      selectedStyle='highlight'
      selectedColor='yellow'
      popupWidth={size.width}
      popupHeight={size.height}
      onHighlight={onHighlight}
      onDismiss={vi.fn()}
    />,
  );
  return { onClick, onHighlight };
};

afterEach(cleanup);

describe('the card over a chosen word', () => {
  test('writes the name of each tool under its sign', () => {
    const { onClick } = show(false);
    for (const name of NAMES) expect(screen.getByText(name)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('says which style and which colour the highlight has', () => {
    const { onHighlight } = show(true);
    const pressed = (name: string) =>
      screen.getByRole('button', { name }).getAttribute('aria-pressed');
    expect(pressed('Select highlight style')).toBe('true');
    expect(pressed('Select underline style')).toBe('false');
    expect(pressed('Select yellow color')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Select red color' }));
    expect(onHighlight).toHaveBeenCalledWith(true);
  });
});

describe('its size', () => {
  test('one row up to five tools, then two rows', () => {
    expect([1, 3, 5, 6, 7, 8, 9].map(toolColumns)).toEqual([1, 3, 5, 3, 4, 4, 5]);
    expect(toolbarSize(8, false, 1000).height - toolbarSize(4, false, 1000).height).toBe(
      TOOL_HEIGHT,
    );
  });

  test('never wider than the page, and wide enough for the colours', () => {
    expect(toolbarSize(9, false, 340).width).toBe(340);
    expect(toolbarSize(1, true, 1000).width).toBe(toolbarSize(4, false, 1000).width);
  });
});
