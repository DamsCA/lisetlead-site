import { useCallback, useEffect, useRef } from 'react';

/**
 * A wheel sends a value per notch: `apply` gets the one it stops on, and gets it
 * at once when the panel closes before that (the last choice used to be lost).
 */
export const useSettled = <T>(apply: (value: T) => void, delay = 400) => {
  const latest = useRef(apply);
  latest.current = apply;
  const waiting = useRef<{ value: T; timer: ReturnType<typeof setTimeout> } | null>(null);

  const flush = useCallback(() => {
    if (!waiting.current) return;
    const { value, timer } = waiting.current;
    clearTimeout(timer);
    waiting.current = null;
    latest.current(value);
  }, []);

  useEffect(() => flush, [flush]);

  return useCallback(
    (value: T) => {
      if (waiting.current) clearTimeout(waiting.current.timer);
      waiting.current = { value, timer: setTimeout(flush, delay) };
    },
    [flush, delay],
  );
};
