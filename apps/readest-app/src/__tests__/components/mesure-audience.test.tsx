import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const chemin = vi.fn(() => '/');
vi.mock('next/navigation', () => ({ usePathname: () => chemin() }));
const mesures: string[] = [];
vi.mock('@/utils/mesure', () => ({ mesurer: (e: string) => mesures.push(e) }));

import MesureAudience from '@/components/MesureAudience';

afterEach(() => {
  cleanup();
  mesures.length = 0;
  delete window.__lelVueEnvoyee;
});

describe('MesureAudience', () => {
  it('counts each page shown', () => {
    const { rerender } = render(<MesureAudience />);
    chemin.mockReturnValue('/library');
    rerender(<MesureAudience />);
    expect(mesures).toEqual(['vue', 'vue']);
    expect(window.__lelVue).toBe(true);
  });

  it('not twice the page whose window counted it before the site was there', () => {
    window.__lelVueEnvoyee = true;
    chemin.mockReturnValue('/');
    const { rerender } = render(<MesureAudience />);
    expect(mesures).toEqual([]);
    chemin.mockReturnValue('/reader');
    rerender(<MesureAudience />);
    expect(mesures).toEqual(['vue']);
  });
});
