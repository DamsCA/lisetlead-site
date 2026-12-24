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

/**
 * Where a recording had really got to when the phone says it is over; null when it is.
 *
 * Under iOS 18, one that starts in the second the app goes behind another is said to be over
 * seven seconds later, its clock already at the end: what was left is never heard (simulated
 * iPhone, 24 Dec 2026). But no recording goes faster than the clock on the wall.
 */
export const suivreLaFin = (a: HTMLMediaElement): (() => number | null) => {
  if (getOSPlatform() !== 'ios') return () => null;
  let depuis = 0;
  let s = 0;
  let vitesse = 1;
  const noter = () => {
    depuis = Date.now();
    s = a.currentTime;
    vitesse = a.playbackRate;
  };
  for (const e of ['play', 'seeking', 'ratechange']) a.addEventListener(e, noter);
  return () => {
    const ecoute = (Date.now() - depuis) / 1000;
    const atteint = s + ecoute * vitesse;
    // Under a second: a page that slept hears of the start and of the end at once.
    return ecoute > 1 && a.duration - atteint > 2 ? atteint : null;
  };
};
