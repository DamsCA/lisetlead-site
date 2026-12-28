import clsx from 'clsx';
import React from 'react';

/** Lis et Lead's cards: softly filled, the same inner space everywhere. */
export const Card: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <section
    className={clsx(
      'bg-base-content/[0.045] eink:border eink:border-base-content rounded-[1.375rem] p-4',
      className,
    )}
  >
    {children}
  </section>
);

/** One choice among several, in gold when it is the one in use. */
export const Choice: React.FC<{
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}> = ({ selected, onClick, children }) => (
  <button
    type='button'
    aria-pressed={selected}
    onClick={onClick}
    className={clsx(
      'flex h-9 min-w-0 items-center justify-center whitespace-nowrap rounded-full px-1 text-sm tabular-nums',
      'transition-colors active:scale-95',
      selected
        ? 'eink:bg-base-content eink:text-base-100 bg-[#e8c06a] font-semibold text-[#101728]'
        : 'bg-base-content/[0.07] eink:border eink:border-base-content',
    )}
  >
    {children}
  </button>
);

export const RoundButton: React.FC<{
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}> = ({ label, onClick, children, className, disabled }) => (
  <button
    type='button'
    title={label}
    aria-label={label}
    onClick={onClick}
    disabled={disabled}
    className={clsx(
      'flex shrink-0 items-center justify-center rounded-full transition-transform active:scale-95',
      'disabled:opacity-40',
      className ?? 'hover:bg-base-content/[0.06] h-11 w-11',
    )}
  >
    {children}
  </button>
);

/** The gold button of the player: play, pause, or the voice on its way. */
export const PLAY_CLASS =
  'bg-[#e8c06a] text-[#101728] shadow-[0_8px_22px_-8px_rgba(150,110,30,0.55)] eink:bg-base-content eink:text-base-100 eink:shadow-none';
