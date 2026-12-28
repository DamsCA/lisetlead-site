import clsx from 'clsx';
import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { selectionFeedback } from '@tauri-apps/plugin-haptics';

export type NotchKind = 'major' | 'mid' | 'minor';

interface NotchWheelProps {
  /** The chosen notch, 0 at the start. */
  notch: number;
  count: number;
  /** Width of one notch: wide enough that a finger stops on the one it wants. */
  notchPx: number;
  label: string;
  value: { now: number; min: number; max: number; text: string };
  kindOf: (notch: number) => NotchKind;
  /** What is written above a major notch. */
  textOf: (notch: number) => string;
  /** The notch PageUp (1) and PageDown (-1) go to. */
  leap: (notch: number, dir: 1 | -1) => number;
  /** Nothing chosen on the wheel for now: it waits, dimmed. */
  idle?: boolean;
  haptics?: boolean;
  onChange: (notch: number) => void;
}

/**
 * A wheel rolled sideways, one notch per value, the chosen one under the centre
 * line. Asked for the speed on 16 Oct 2026 in place of the - and + buttons, then
 * for the sleep timer's minutes (28 Dec 2026).
 */
const NotchWheel: React.FC<NotchWheelProps> = ({
  notch,
  count,
  notchPx,
  label,
  value,
  kindOf,
  textOf,
  leap,
  idle: isIdle,
  haptics,
  onChange,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const lastNotch = useRef(notch);
  const rolling = useRef(false);
  /** Where a value put the wheel: the scroll event that follows is not a choice.
   * (A key pressed several times took one notch only, 28 Dec 2026.) */
  const placedAt = useRef<number | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const frame = useRef(0);

  // Follow a value set from outside (a preset), never while the finger rolls.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || rolling.current) return;
    lastNotch.current = notch;
    el.scrollLeft = notch * notchPx;
    placedAt.current = el.scrollLeft;
  }, [notch, notchPx]);

  const select = (next: number) => {
    const chosen = Math.max(0, Math.min(count - 1, next));
    if (chosen === lastNotch.current) return;
    lastNotch.current = chosen;
    if (haptics) void selectionFeedback().catch(() => {});
    onChange(chosen);
  };

  const handleScroll = () => {
    const at = ref.current?.scrollLeft ?? 0;
    if (placedAt.current !== null && Math.abs(at - placedAt.current) < 1) return;
    placedAt.current = null;
    rolling.current = true;
    if (idle.current) clearTimeout(idle.current);
    idle.current = setTimeout(() => {
      rolling.current = false;
    }, 250);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = ref.current;
      if (el) select(Math.round(el.scrollLeft / notchPx));
    });
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const from = lastNotch.current;
    const next =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? from + 1
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? from - 1
          : e.key === 'PageUp'
            ? leap(from, 1)
            : e.key === 'PageDown'
              ? leap(from, -1)
              : null;
    if (next === null) return;
    e.preventDefault();
    // The wheel follows the keys, even just after a finger.
    rolling.current = false;
    select(next);
  };

  // On the wheel itself: a Dialog stops the keys on their way up, and React's own
  // handler never heard them. The browser rolled the wheel instead, one notch for
  // seven presses (28 Dec 2026).
  const pressed = useRef(handleKeyDown);
  pressed.current = handleKeyDown;
  useEffect(() => {
    const el = ref.current;
    const onKey = (e: KeyboardEvent) => pressed.current(e);
    el?.addEventListener('keydown', onKey);
    return () => el?.removeEventListener('keydown', onKey);
  }, []);

  const fade = 'linear-gradient(to right, transparent, black 18%, black 82%, transparent)';
  return (
    <div className={clsx('relative transition-opacity', isIdle && 'opacity-45')}>
      <div
        ref={ref}
        role='slider'
        tabIndex={0}
        aria-label={label}
        aria-valuemin={value.min}
        aria-valuemax={value.max}
        aria-valuenow={value.now}
        aria-valuetext={value.text}
        onScroll={handleScroll}
        className='h-14 snap-x snap-mandatory overflow-x-auto overscroll-x-contain [&::-webkit-scrollbar]:hidden'
        style={{
          scrollbarWidth: 'none',
          maskImage: fade,
          WebkitMaskImage: fade,
          touchAction: 'pan-x',
        }}
      >
        <div
          className='flex h-full'
          style={{ paddingInline: `calc(50% - ${notchPx / 2}px)`, width: 'max-content' }}
        >
          {Array.from({ length: count }, (_, i) => {
            const kind = kindOf(i);
            return (
              <div
                key={i}
                className='relative flex h-full shrink-0 snap-center items-end justify-center'
                style={{ width: notchPx }}
              >
                {kind === 'major' && (
                  <span className='absolute top-0 whitespace-nowrap text-[11px] tabular-nums opacity-70'>
                    {textOf(i)}
                  </span>
                )}
                <span
                  className={clsx(
                    'mb-1 w-px rounded-full',
                    kind === 'major' && 'bg-base-content h-6',
                    kind === 'mid' && 'bg-base-content/60 h-4',
                    kind === 'minor' && 'bg-base-content/30 h-2.5',
                  )}
                />
              </div>
            );
          })}
        </div>
      </div>
      {/* The value under this line is the chosen one. */}
      <div className='pointer-events-none absolute bottom-0 left-1/2 h-9 w-1 -translate-x-1/2 rounded-full bg-[#e8c06a]' />
    </div>
  );
};

export default NotchWheel;
