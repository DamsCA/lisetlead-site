import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const telephone = vi.hoisted(() => ({
  safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 },
  statusBarHeight: 24,
  systemUIVisible: false,
}));
vi.mock('@/store/themeStore', () => ({ useThemeStore: () => telephone }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));

import { Cadre } from '@/app/mois/pieces';

const haut = (top: number, visible: boolean) => {
  telephone.safeAreaInsets.top = top;
  telephone.systemUIVisible = visible;
  const { container } = render(<Cadre>texte</Cadre>);
  return (container.querySelector('main > div > div') as HTMLElement).style.paddingTop;
};

describe('the month screens and the status bar', () => {
  afterEach(cleanup);

  it('start under the status bar on an Android phone without a camera cutout', () => {
    expect(haut(0, true)).toBe('36px');
  });

  it('keep the larger of the two when there is a cutout, or on an iPhone', () => {
    expect(haut(59, true)).toBe('71px');
  });

  it('add nothing in a browser', () => {
    expect(haut(0, false)).toBe('12px');
  });
});
