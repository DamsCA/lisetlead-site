import clsx from 'clsx';
import React from 'react';

interface DockPanelProps {
  open: boolean;
  label: string;
  /** From the bottom of the screen (barPlace.ts). */
  bottomOffset: string;
  forceMobileLayout: boolean;
  children: React.ReactNode;
}

/**
 * What the dock's buttons open over the page: theme, progress, text. One card
 * for the three, with the same edges and the same gaps, and solid: the page's
 * lines used to run through the sliders (28 Dec 2026).
 */
export const DockPanel: React.FC<DockPanelProps> = ({
  open,
  label,
  bottomOffset,
  forceMobileLayout,
  children,
}) => (
  <section
    aria-label={label}
    className={clsx(
      'lel-panel bg-base-100 text-base-content absolute inset-x-3 flex flex-col gap-5 p-5',
      // On e-ink the dock is a plain band: the panel stands on it, edge to edge.
      'eink:border-base-content eink:inset-x-0 eink:-mb-[17px] eink:border-t',
      'transition-[opacity,transform,visibility] duration-200',
      !forceMobileLayout && 'sm:hidden',
      open
        ? 'pointer-events-auto translate-y-0 opacity-100'
        : 'pointer-events-none invisible translate-y-6 opacity-0',
    )}
    style={{ bottom: bottomOffset }}
  >
    {children}
  </section>
);
