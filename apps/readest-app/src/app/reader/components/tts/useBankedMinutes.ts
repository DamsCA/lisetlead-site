import { useEffect, useState } from 'react';
import { eventDispatcher } from '@/utils/event';

/** The minutes of voice already downloaded ahead: they play without a network. */
export const useBankedMinutes = (bookKey: string) => {
  const [minutes, setMinutes] = useState(0);
  useEffect(() => {
    const mine = (detail?: { bookKey?: string }) => !detail?.bookKey || detail.bookKey === bookKey;
    const onBanked = (event: CustomEvent) => {
      const detail = event.detail as { bookKey?: string; minutes?: number };
      if (mine(detail)) setMinutes(detail?.minutes ?? 0);
    };
    const onState = (event: CustomEvent) => {
      const detail = event.detail as { bookKey?: string; state?: string };
      if (mine(detail) && detail?.state === 'stopped') setMinutes(0);
    };
    eventDispatcher.on('tts-banked-ahead', onBanked);
    eventDispatcher.on('tts-playback-state', onState);
    return () => {
      eventDispatcher.off('tts-banked-ahead', onBanked);
      eventDispatcher.off('tts-playback-state', onState);
    };
  }, [bookKey]);
  return minutes;
};
