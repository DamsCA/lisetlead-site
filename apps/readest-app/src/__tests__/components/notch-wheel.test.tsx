import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useRef, useState } from 'react';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('@tauri-apps/plugin-haptics', () => ({ selectionFeedback: vi.fn(async () => {}) }));

import NotchWheel from '@/app/reader/components/tts/NotchWheel';

const PX = 12;
const chosen = vi.fn();

/** The sleep timer's wheel: one notch per minute. */
const Minutes = () => {
  const [notch, setNotch] = useState(30);
  return (
    <NotchWheel
      notch={notch}
      count={121}
      notchPx={PX}
      label='Minutes'
      value={{ now: notch, min: 0, max: 120, text: `${notch} min` }}
      kindOf={() => 'minor'}
      textOf={String}
      leap={(from, dir) => from + 5 * dir}
      onChange={(next) => {
        chosen(next);
        setNotch(next);
      }}
    />
  );
};

/** The player's sheet: like every Dialog, it lets no key go further up. */
const Sheet = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.addEventListener('keydown', (e) => e.stopPropagation());
  }, []);
  return (
    <div ref={ref}>
      <Minutes />
    </div>
  );
};

afterEach(() => {
  cleanup();
  chosen.mockClear();
});

const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
const now = () => screen.getByRole('slider').getAttribute('aria-valuenow');

describe('the wheel of the minutes and of the speed', () => {
  test('goes on by one notch at every press of a key', async () => {
    render(<Sheet />);
    const wheel = screen.getByRole('slider');
    for (let i = 0; i < 7; i++) {
      await act(async () => {
        fireEvent.keyDown(wheel, { key: 'ArrowRight' });
        await frame();
        // The browser tells of the wheel's own move a frame later, as the next key
        // comes: it was taken for a finger, and put the value back.
        fireEvent.scroll(wheel);
      });
    }
    await act(frame);
    expect(now()).toBe('37');
    expect(wheel.scrollLeft).toBe(37 * PX);
    fireEvent.keyDown(wheel, { key: 'ArrowLeft' });
    fireEvent.keyDown(wheel, { key: 'PageUp' });
    expect(now()).toBe('41');
  });

  test('takes the notch a finger stops on', async () => {
    render(<Minutes />);
    const wheel = screen.getByRole('slider');
    wheel.scrollLeft = 47 * PX + 3;
    fireEvent.scroll(wheel);
    await waitFor(() => expect(now()).toBe('47'));
    expect(chosen).toHaveBeenCalledTimes(1);
  });

  test('follows a key pressed just after a finger', async () => {
    render(<Minutes />);
    const wheel = screen.getByRole('slider');
    wheel.scrollLeft = 47 * PX;
    fireEvent.scroll(wheel);
    await waitFor(() => expect(now()).toBe('47'));
    fireEvent.keyDown(wheel, { key: 'ArrowRight' });
    expect(now()).toBe('48');
    expect(wheel.scrollLeft).toBe(48 * PX);
  });
});
