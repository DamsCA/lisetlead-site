import { useEffect, useState } from 'react';
import { SleepState, sleepLeft } from '@/utils/sleepTimer';

/** What is left before the voice stops, in ms, second by second while it reads. */
export const useSleepLeft = (state: SleepState) => {
  const [left, setLeft] = useState(() => sleepLeft(state));
  useEffect(() => {
    setLeft(sleepLeft(state));
    if (!state.deadline) return;
    const id = setInterval(() => setLeft(sleepLeft(state)), 1000);
    return () => clearInterval(id);
  }, [state]);
  return left;
};
