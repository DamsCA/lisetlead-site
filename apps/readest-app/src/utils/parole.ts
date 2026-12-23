import { getOSPlatform } from './misc';

/**
 * Two players take turns so that no gap is heard: one reads while the other already
 * holds what follows. But the iPhone's locked screen shows the last one loaded, even at
 * rest: its button said « play » while the voice was reading, and could not stop it. A
 * muted player never shows there: the one that waits is muted until its turn.
 */
export const donnerLaParole = (lit: HTMLMediaElement, attend: HTMLMediaElement) => {
  if (getOSPlatform() !== 'ios') return;
  attend.muted = true;
  lit.muted = false;
};
