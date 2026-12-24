import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Unite } from '@/libs/ouiread/mois/texte';
import { type Instant, LecteurSeance } from '@/services/mois/lecteurSeance';
import { type Morceau, PanneVoix } from '@/services/mois/voixSeance';

vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));

// The phone's audio element, reduced to what the player uses.
class FauxAudio extends EventTarget {
  static tous: FauxAudio[] = [];
  src = '';
  currentTime = 0;
  duration = 30;
  readyState = 1;
  paused = true;
  ended = false;
  muted = false;
  playbackRate = 1;
  defaultPlaybackRate = 1;
  /** Started then stopped in the same breath: the phone believes that it still plays. */
  trompe = false;
  constructor() {
    super();
    FauxAudio.tous.push(this);
  }
  setAttribute() {}
  removeAttribute() {
    this.src = '';
  }
  load() {
    this.currentTime = 0;
    this.ended = false;
  }
  async play() {
    const auRepos = this.paused;
    this.paused = this.ended = false;
    if (auRepos) this.dispatchEvent(new Event('play'));
    if (!this.paused) this.dispatchEvent(new Event('playing'));
  }
  pause() {
    this.trompe = false;
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
  finir() {
    this.ended = true;
    this.paused = true;
    this.dispatchEvent(new Event('ended'));
  }
  /** The phone itself, not us. */
  couper() {
    FauxAudio.prototype.pause.call(this);
  }
  relancer() {
    if (!this.ended) void FauxAudio.prototype.play.call(this);
  }
}

const phrase = (texte: string) => ({ bloc: 0, titre: false, texte });
const unite = (...textes: string[]): Unite => ({
  dit: textes.join(' '),
  phrases: textes.map(phrase),
});
// Three sentences, then two: the second recording starts at sentence 3.
const UNITES = [unite('Aaaa.', 'Bbbb.', 'Cccc.'), unite('Dddd.', 'Eeee.')];
const morceau = (): Morceau => ({ octets: new ArrayBuffer(8), mots: [], duree: 30 });
const tour = () => new Promise((oui) => setTimeout(oui, 0));
const quiJoue = () => FauxAudio.tous.filter((a) => !a.paused);

describe('LecteurSeance', () => {
  let dits: Instant[] = [];
  const dernier = () => dits[dits.length - 1]!;

  beforeEach(() => {
    dits = [];
    FauxAudio.tous = [];
    vi.stubGlobal('Audio', FauxAudio);
    let n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('goes from a recording to the next inside « ended », with nothing to wait for', async () => {
    const l = new LecteurSeance(
      UNITES,
      async () => morceau(),
      (i) => dits.push(i),
    );
    l.jouer();
    await tour();
    expect(dernier()).toMatchObject({ phase: 'lecture', unite: 0, phrase: 0 });

    quiJoue()[0]!.finir();
    // No « await » here: with the phone locked, nothing else would run.
    expect(quiJoue()).toHaveLength(1);
    expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1, phrase: 3 });

    quiJoue()[0]!.finir();
    expect(dernier()).toMatchObject({ phase: 'fin', ecoule: 60, total: 60 });
  });

  it('keeps the sentence when the voice does not come, and starts again from it', async () => {
    let panne = true;
    const l = new LecteurSeance(
      UNITES,
      async () => {
        if (panne) throw new PanneVoix('quota');
        return morceau();
      },
      (i) => dits.push(i),
    );
    l.allerPhrase(2);
    expect(dernier()).toMatchObject({ phase: 'charge', phrase: 2 });
    await tour();
    expect(dernier()).toMatchObject({ phase: 'panne', panne: 'quota', phrase: 2 });

    panne = false;
    l.jouer();
    await tour();
    expect(dernier()).toMatchObject({ phase: 'lecture', panne: null, phrase: 2 });
    // The third of three equal sentences, in thirty seconds.
    expect(quiJoue()[0]!.currentTime).toBeCloseTo(20, 1);
  });

  // An iPhone under iOS 18, when a recording starts just as the app goes behind another.
  describe('a recording said to be over too early', () => {
    const attendre = (secondes: number) => vi.advanceTimersByTimeAsync(secondes * 1000);
    const lancer = async () => {
      const l = new LecteurSeance(
        UNITES,
        async () => morceau(),
        (i) => dits.push(i),
      );
      l.jouer();
      await attendre(0.01);
      return l;
    };
    let telephone: { mockRestore: () => void; mockReturnValue: (v: string) => void };
    beforeEach(() => {
      vi.useFakeTimers();
      telephone = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
    });
    afterEach(() => {
      vi.useRealTimers();
      telephone.mockRestore();
    });
    /** The phone's clock is at the end, whatever was heard. */
    const finirTropTot = () => {
      quiJoue()[0]!.currentTime = 30;
      quiJoue()[0]!.finir();
    };

    it('goes on from the second it had really reached', async () => {
      await lancer();
      await attendre(7);
      finirTropTot();
      await attendre(0.01);
      expect(dernier()).toMatchObject({ phase: 'lecture', unite: 0 });
      expect(quiJoue()).toHaveLength(1);
      expect(quiJoue()[0]!.currentTime).toBeCloseTo(6, 1);
      // The rest of it, then the next.
      await attendre(24);
      quiJoue()[0]!.finir();
      expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1 });
    });

    it('asks once only: a phone that insists gets the next recording', async () => {
      await lancer();
      await attendre(7);
      finirTropTot();
      await attendre(2);
      finirTropTot();
      expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1 });
    });

    it('believes the other phones: they do not do that', async () => {
      telephone.mockReturnValue('Android');
      await lancer();
      await attendre(7);
      finirTropTot();
      expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1 });
    });

    it('counts the speed, and a jump made by the reader', async () => {
      const l = await lancer();
      l.vitesse = 1.5;
      quiJoue()[0]!.dispatchEvent(new Event('ratechange'));
      await attendre(20);
      quiJoue()[0]!.finir();
      expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1 });
      l.decaler(25);
      quiJoue()[0]!.dispatchEvent(new Event('seeking'));
      await attendre(3.4);
      quiJoue()[0]!.finir();
      expect(dernier()).toMatchObject({ phase: 'fin' });
    });
  });

  it('forgets what was asked before a jump', async () => {
    const attentes: Array<() => void> = [];
    const l = new LecteurSeance(
      UNITES,
      () => new Promise((oui) => attentes.push(() => oui(morceau()))),
      (i) => dits.push(i),
    );
    l.allerPhrase(0);
    l.allerPhrase(4);
    for (const donner of attentes) donner();
    await tour();
    expect(quiJoue()).toHaveLength(1);
    expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1, phrase: 4 });
  });

  it('reads the next recording from its beginning, after going back from it', async () => {
    const l = new LecteurSeance(
      UNITES,
      async () => morceau(),
      (i) => dits.push(i),
    );
    l.jouer();
    await tour();
    quiJoue()[0]!.finir();
    quiJoue()[0]!.currentTime = 7;
    quiJoue()[0]!.dispatchEvent(new Event('timeupdate'));
    expect(dernier()).toMatchObject({ unite: 1, s: 7 });
    l.decaler(-15);
    await tour();
    expect(dernier()).toMatchObject({ phase: 'lecture', unite: 0, s: 22 });
    quiJoue()[0]!.finir();
    expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1 });
    expect(quiJoue()[0]!.currentTime).toBe(0);
  });

  it('stays silent once left', async () => {
    const l = new LecteurSeance(
      UNITES,
      async () => morceau(),
      (i) => dits.push(i),
    );
    l.jouer();
    await tour();
    l.detruire();
    const avant = dits.length;
    await tour();
    expect(quiJoue()).toHaveLength(0);
    expect(dits).toHaveLength(avant);
  });

  it('goes on when the phone gives the voice back after a call', async () => {
    const l = new LecteurSeance(
      UNITES,
      async () => morceau(),
      (i) => dits.push(i),
    );
    l.jouer();
    await l.aller(0);
    await tour();
    expect(dernier().phase).toBe('lecture');
    const [voix] = quiJoue();

    voix!.pause(); // The call comes in: the phone cuts the voice, nobody touched the button.
    expect(dernier().phase).toBe('pause');
    expect(l.ecoute).toBe(false);

    await voix!.play(); // It is over: the phone starts the element again by itself.
    expect(dernier().phase).toBe('lecture');
    l.basculer(); // And the button stops it, as the reader sees it playing.
    expect(quiJoue()).toHaveLength(0);
    expect(dernier().phase).toBe('pause');
  });

  // Back in the app, an iPhone starts again by itself a player that has read in the meantime.
  describe('back in the app, on an iPhone', () => {
    const ouvrir = async () => {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('iPhone');
      const l = new LecteurSeance(
        [...UNITES, unite('Ffff.')],
        async () => morceau(),
        (i) => dits.push(i),
      );
      l.jouer();
      await l.aller(0);
      await tour();
      quiJoue()[0]!.finir();
      await tour();
      expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1 });
      return l;
    };
    const quiAttend = () => FauxAudio.tous.find((a) => a.muted)!;

    it('keeps the next recording at rest, and whole', async () => {
      await ouvrir();
      quiAttend().currentTime = 0.2;
      quiAttend().relancer();
      expect(quiJoue()).toHaveLength(1);
      expect(quiJoue()[0]!.muted).toBe(false);
      expect(quiAttend().currentTime).toBe(0);
      quiAttend().trompe = true;
      quiJoue()[0]!.finir();
      expect(dernier()).toMatchObject({ phase: 'lecture', unite: 2, s: 0 });
      expect(quiJoue()).toHaveLength(1);
      // The phone does nothing for a player that it believes to be playing.
      expect(quiJoue()[0]!.trompe).toBe(false);
    });

    it('stays paused when the reader had paused on the locked screen', async () => {
      const l = await ouvrir();
      const [voix] = quiJoue();
      l.pause();
      voix!.relancer();
      expect(quiJoue()).toHaveLength(0);
      expect(dernier().phase).toBe('pause');
      expect(l.ecoute).toBe(false);
      l.basculer();
      await tour();
      expect(quiJoue()).toEqual([voix]);
      expect(dernier().phase).toBe('lecture');
    });

    it('still takes the voice back after a call', async () => {
      await ouvrir();
      const [voix] = quiJoue();
      voix!.couper();
      expect(dernier().phase).toBe('pause');
      voix!.relancer();
      expect(quiJoue()).toEqual([voix]);
      expect(dernier().phase).toBe('lecture');
    });
  });

  it('stays paused when « playing » comes late, after the reader paused', async () => {
    const l = new LecteurSeance(
      UNITES,
      async () => morceau(),
      (i) => dits.push(i),
    );
    l.jouer();
    await l.aller(0);
    await tour();
    const [voix] = quiJoue();
    l.pause();
    voix!.dispatchEvent(new Event('playing'));
    expect(dernier().phase).toBe('pause');
    expect(l.ecoute).toBe(false);
  });

  // A tap, then two more, before the first sound: it takes a moment to start, and a phone
  // call leaves the request without any answer.
  it.each([
    ['is cut by the pause', true],
    ['never gets an answer', false],
  ])('starts again after a pause when the first request %s', async (_, repond) => {
    let refuser = (_e: DOMException) => {};
    vi.spyOn(FauxAudio.prototype, 'play').mockImplementationOnce(
      () => new Promise<void>((_oui, non) => (refuser = non)),
    );
    const l = new LecteurSeance(
      UNITES,
      async () => morceau(),
      (i) => dits.push(i),
    );
    l.jouer();
    void l.aller(0);
    await tour();
    expect(dernier().phase).toBe('charge');

    l.basculer();
    if (repond) refuser(new DOMException('Interrupted by a pause', 'AbortError'));
    await tour();
    expect(dernier().phase).toBe('pause');

    l.basculer();
    await tour();
    expect(quiJoue()).toHaveLength(1);
    expect(dernier().phase).toBe('lecture');
  });

  it('keeps « loading » after a pause while the recording is on its way', async () => {
    let donner = () => {};
    const l = new LecteurSeance(
      UNITES,
      () => new Promise((oui) => (donner = () => oui(morceau()))),
      (i) => dits.push(i),
    );
    l.jouer();
    void l.aller(0);
    l.basculer();
    expect(dernier().phase).toBe('charge');
    donner();
    await tour();
    expect(dernier().phase).toBe('pause');
    expect(quiJoue()).toHaveLength(0);
  });

  describe('during a phone call, when « play » gets no answer', () => {
    let l: LecteurSeance;
    beforeEach(async () => {
      vi.useFakeTimers();
      l = new LecteurSeance(
        UNITES,
        async () => morceau(),
        (i) => dits.push(i),
      );
    });
    afterEach(() => vi.useRealTimers());
    const muet = () =>
      vi
        .spyOn(FauxAudio.prototype, 'play')
        .mockImplementationOnce(() => new Promise<void>(() => {}));

    it('does not load for ever: the button is back, and plays at the first tap', async () => {
      muet();
      l.jouer();
      void l.aller(0);
      await vi.advanceTimersByTimeAsync(7000);
      expect(dernier().phase).toBe('charge');
      await vi.advanceTimersByTimeAsync(2000);
      expect(dernier().phase).toBe('pause');

      l.basculer();
      await vi.advanceTimersByTimeAsync(0);
      expect(quiJoue()).toHaveLength(1);
      // Answered: nothing pauses it later.
      await vi.advanceTimersByTimeAsync(20000);
      expect(dernier().phase).toBe('lecture');
    });

    it('asks again at each tap on « play »', async () => {
      l.jouer();
      await vi.advanceTimersByTimeAsync(0);
      l.basculer();
      expect(dernier().phase).toBe('pause');

      muet();
      l.basculer();
      await vi.advanceTimersByTimeAsync(500);
      expect(quiJoue()).toHaveLength(0);
      l.basculer();
      await vi.advanceTimersByTimeAsync(0);
      expect(quiJoue()).toHaveLength(1);
      expect(dernier().phase).toBe('lecture');
    });
  });

  it('fetches again a recording that could not be read while it waited', async () => {
    const demandes: number[] = [];
    const l = new LecteurSeance(
      UNITES,
      async (i) => {
        demandes.push(i);
        return morceau();
      },
      (i) => dits.push(i),
    );
    l.jouer();
    await tour();
    const lit = quiJoue()[0]!;
    FauxAudio.tous.find((a) => a !== lit)!.dispatchEvent(new Event('error'));
    lit.finir();
    await tour();
    expect(demandes).toEqual([0, 1, 1]);
    expect(quiJoue()).toHaveLength(1);
    expect(dernier()).toMatchObject({ phase: 'lecture', unite: 1 });
  });

  // Its locked screen shows the last element loaded, even at rest: the button said
  // « play » while the voice was reading, and could not stop it.
  it('mutes the element that waits, on an iPhone only', async () => {
    const telephone = vi.spyOn(navigator, 'userAgent', 'get');
    const trois = [...UNITES, unite('Ffff.')];
    const sons = () => FauxAudio.tous.map((a) => a.muted);
    const ouvrir = async (nom: string) => {
      telephone.mockReturnValue(nom);
      FauxAudio.tous = [];
      const l = new LecteurSeance(
        trois,
        async () => morceau(),
        (i) => dits.push(i),
      );
      l.jouer();
      await l.aller(0);
      await tour();
      expect(FauxAudio.tous.every((a) => a.src)).toBe(true); // The next one is loaded.
      return l;
    };

    const l = await ouvrir('Mozilla/5.0 (iPhone; CPU iPhone OS 26_5 like Mac OS X)');
    expect(sons()).toEqual([false, true]);
    quiJoue()[0]!.finir();
    expect(quiJoue()[0]!.muted).toBe(false);
    expect(sons()).toEqual([true, false]);
    await tour();
    quiJoue()[0]!.finir();
    expect(sons()).toEqual([false, true]);
    await tour();

    l.pause(); // At rest, it is still the one the locked screen must show.
    expect(sons()).toEqual([false, true]);
    await l.aller(1); // Held by the other element.
    expect(sons()).toEqual([true, false]);
    l.jouer();
    await tour();
    expect(quiJoue()).toHaveLength(1);
    expect(quiJoue()[0]!.muted).toBe(false);

    await ouvrir('Mozilla/5.0 (Linux; Android 14)');
    expect(sons()).toEqual([false, false]);
  });
});
