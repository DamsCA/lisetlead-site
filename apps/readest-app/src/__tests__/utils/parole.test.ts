import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { surDemande } from '@/utils/parole';

const telephone = vi.hoisted(() => ({ systeme: 'ios' }));
vi.mock('@/utils/misc', async (original) => ({
  ...(await original<object>()),
  getOSPlatform: () => telephone.systeme,
}));

/** A player as the iPhone runs it: what it believes to be playing, it does not start. */
class Lecteur extends EventTarget {
  paused = true;
  ended = false;
  muted = false;
  currentTime = 0;
  croitJouer = false;
  entendu = false;
  play() {
    const auRepos = this.paused;
    this.paused = false;
    if (!this.croitJouer) this.entendu = this.croitJouer = true;
    if (auRepos) this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.entendu = this.croitJouer = false;
  }
}

describe('a player that starts only when asked', () => {
  let a: Lecteur;
  const parLeTelephone = () => void Lecteur.prototype.play.call(a);
  beforeEach(() => {
    telephone.systeme = 'ios';
    a = new Lecteur();
    surDemande(a as unknown as HTMLMediaElement);
  });
  afterEach(() => void vi.unstubAllGlobals());

  it('is stopped when the phone starts it by itself, and speaks when its turn comes', () => {
    a.muted = true;
    a.currentTime = 0.2;
    parLeTelephone();
    expect(a).toMatchObject({ paused: true, entendu: false, currentTime: 0 });
    // The news that it had started comes after the stop.
    a.croitJouer = true;
    a.muted = false;
    void a.play();
    expect(a.entendu).toBe(true);
  });

  it('speaks again after a pause that came as it was starting', () => {
    void a.play();
    a.pause();
    a.croitJouer = true;
    void a.play();
    expect(a.entendu).toBe(true);
  });

  it('takes the voice back from the phone when nobody had stopped it', () => {
    void a.play();
    Lecteur.prototype.pause.call(a);
    parLeTelephone();
    expect(a.entendu).toBe(true);
  });

  it.each([
    ['Android', 'android', 5, false],
    ['a Mac', 'macos', 0, false],
    ['an iPad, which says it is a Mac', 'macos', 5, true],
  ])('on %s: watched only if iOS runs it', (_, systeme, doigts, garde) => {
    telephone.systeme = systeme;
    vi.stubGlobal('navigator', { ...navigator, maxTouchPoints: doigts });
    const b = new Lecteur();
    surDemande(b as unknown as HTMLMediaElement);
    expect(b.play !== Lecteur.prototype.play).toBe(garde);
    expect(b.pause !== Lecteur.prototype.pause).toBe(garde);
  });
});
