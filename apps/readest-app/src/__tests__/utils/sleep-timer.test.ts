import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_SLEEP_MINUTES,
  SleepState,
  SleepTimer,
  clampSleepMinutes,
  formatCountdown,
  sleepLeft,
} from '@/utils/sleepTimer';

const MINUTE = 60_000;

describe('the voice’s sleep timer', () => {
  let end: ReturnType<typeof vi.fn>;
  let state: SleepState;
  let timer: SleepTimer;

  beforeEach(() => {
    vi.useFakeTimers();
    end = vi.fn();
    state = { deadline: 0, leftMs: 0 };
    timer = new SleepTimer(end as () => void, (next) => {
      state = next;
    });
  });
  afterEach(() => {
    timer.clear();
    vi.useRealTimers();
  });

  it('stops the voice after any number of minutes', () => {
    timer.set(37, true);
    vi.advanceTimersByTime(37 * MINUTE - 1000);
    expect(end).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(end).toHaveBeenCalledTimes(1);
    expect(timer.armed).toBe(false);
    expect(sleepLeft(state)).toBe(0);
  });

  it('counts only while the voice reads', () => {
    timer.set(10, true);
    vi.advanceTimersByTime(4 * MINUTE);
    timer.pause();
    expect(sleepLeft(state)).toBe(6 * MINUTE);
    vi.advanceTimersByTime(60 * MINUTE);
    expect(end).not.toHaveBeenCalled();
    expect(sleepLeft(state)).toBe(6 * MINUTE);
    timer.run();
    vi.advanceTimersByTime(6 * MINUTE);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('set while the voice is paused, waits for it', () => {
    timer.set(5, false);
    vi.advanceTimersByTime(20 * MINUTE);
    expect(end).not.toHaveBeenCalled();
    timer.run();
    vi.advanceTimersByTime(5 * MINUTE);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('gives a few more minutes', () => {
    timer.set(1, true);
    timer.add(5);
    vi.advanceTimersByTime(5 * MINUTE);
    expect(end).not.toHaveBeenCalled();
    vi.advanceTimersByTime(MINUTE);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('is asked at each sentence, a phone’s own timers sleeping with its screen', () => {
    timer.set(10, true);
    vi.setSystemTime(Date.now() + 9 * MINUTE);
    timer.check();
    expect(end).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + 2 * MINUTE);
    timer.check();
    timer.check();
    expect(end).toHaveBeenCalledTimes(1);
  });

  it('goes with the voice, and with the choice of none', () => {
    timer.set(10, true);
    timer.clear();
    vi.advanceTimersByTime(20 * MINUTE);
    timer.set(10, true);
    timer.set(0, true);
    vi.advanceTimersByTime(20 * MINUTE);
    expect(end).not.toHaveBeenCalled();
  });

  it('keeps the minutes within a night, and writes the countdown', () => {
    expect(clampSleepMinutes(0)).toBe(1);
    expect(clampSleepMinutes(47.4)).toBe(47);
    expect(clampSleepMinutes(9999)).toBe(MAX_SLEEP_MINUTES);
    expect(formatCountdown(24 * MINUTE + 9500)).toBe('24:10');
    expect(formatCountdown(65 * MINUTE)).toBe('1:05:00');
  });
});
