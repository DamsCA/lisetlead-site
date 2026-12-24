import { getOSPlatform } from './misc';

/** An iPad in Safari says it is a Mac, but its screen takes several fingers. */
const surIOS = () =>
  getOSPlatform() === 'ios' || (getOSPlatform() === 'macos' && navigator.maxTouchPoints > 1);

/**
 * Two players take turns so that no gap is heard: one reads while the other already
 * holds what follows. But the iPhone's locked screen shows the last one loaded, even at
 * rest: its button said « play » while the voice was reading, and could not stop it. A
 * muted player never shows there: the one that waits is muted until its turn.
 */
export const donnerLaParole = (lit: HTMLMediaElement, attend: HTMLMediaElement) => {
  if (!surIOS()) return;
  attend.muted = true;
  lit.muted = false;
};

/**
 * A player starts only when we ask. When one comes back to the app, the iPhone starts again
 * by itself a player that has read in the meantime: even paused since, even waiting by now
 * with what follows, which would be well under way when its turn comes (WebKit,
 * visibilityChanged() in MediaElementSession.cpp). After a call the phone still gives the
 * voice back: nobody had stopped it.
 *
 * And a player stopped just as it was starting may be thought to be playing still: started
 * again, it is given nothing to do, and the voice stays silent while the page believes it
 * reads (twice out of four, simulated iPhone under iOS 26.2, 24 Dec 2026). Stopping it once
 * more, at rest, sets that right.
 */
export const surDemande = (a: HTMLMediaElement) => {
  if (!surIOS()) return;
  const { play, pause } = a;
  let demande = false;
  let arrete = false;
  a.play = () => {
    if (arrete && a.paused) pause.call(a);
    arrete = false;
    demande = true;
    return play.call(a);
  };
  a.pause = () => {
    demande = false;
    arrete = true;
    pause.call(a);
  };
  a.addEventListener('ended', () => {
    if (a.ended) demande = false;
  });
  a.addEventListener('play', () => {
    if (demande) return;
    a.pause();
    // Muted, it waits: it will start from the beginning.
    if (a.muted) a.currentTime = 0;
  });
};

/**
 * Where a recording had really got to when the phone says it is over; null when it is.
 *
 * Under iOS 18, one that starts in the second the app goes behind another is said to be over
 * seven seconds later, its clock already at the end: what was left is never heard (simulated
 * iPhone, 24 Dec 2026). But no recording goes faster than the clock on the wall.
 */
export const suivreLaFin = (a: HTMLMediaElement): (() => number | null) => {
  if (!surIOS()) return () => null;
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
