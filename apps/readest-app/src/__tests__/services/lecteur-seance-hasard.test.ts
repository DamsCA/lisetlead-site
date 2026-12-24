import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Unite } from '@/libs/ouiread/mois/texte';
import { LecteurSeance } from '@/services/mois/lecteurSeance';
import { type Morceau, PanneVoix } from '@/services/mois/voixSeance';

// Taps drawn at random, at any moment: whatever came before, the voice is not stuck and
// the button does what it says at the first tap. This is how the pause during a phone
// call was found to need two taps (24 Dec 2026).

vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));
// The iPhone, where the element that waits is muted (utils/parole.ts).
vi.mock('@/utils/misc', async (original) => ({
  ...(await original<object>()),
  getOSPlatform: () => 'ios',
}));

let graine = 1;
const alea = () => {
  graine = (graine * 1103515245 + 12345) & 0x7fffffff;
  return graine / 0x7fffffff;
};
const entre = (a: number, b: number) => a + alea() * (b - a);
const unFois = (p: number) => alea() < p;

/** What the phone goes through. */
const CALME = {
  appel: false,
  ailleurs: false,
  lent: 0,
  illisible: 0,
  reseau: 0,
  finFausse: 0,
  duree: 30,
};
const monde = { ...CALME };

/** The web view's audio element: events come later, and « play » may never be answered. */
class FauxAudio extends EventTarget {
  static tous: FauxAudio[] = [];
  duration = Number.NaN;
  readyState = 0;
  paused = true;
  ended = false;
  muted = false;
  defaultPlaybackRate = 1;
  #temps = 0;
  #vitesse = 1;
  /** Seconds before the phone says that it is over, though it is not. */
  #finFausse = Infinity;
  #src = '';
  #casse = false;
  #retenu = false;
  /** What the phone believes. Stopped as it was starting, it may go on believing it plays. */
  #croitJouer = false;
  #lanceA = 0;
  /** Interruptions left open, each time the page was hidden while this one was not heard. */
  #absences: { ignoree: boolean }[] = [];
  #aReprendre = false;
  #chargement = 0;
  #demandes: { oui: () => void; non: (e: unknown) => void }[] = [];
  #marche: ReturnType<typeof setInterval> | undefined;

  constructor() {
    super();
    FauxAudio.tous.push(this);
  }
  get src() {
    return this.#src;
  }
  set src(v: string) {
    this.#src = v;
    this.load();
  }
  get currentTime() {
    return this.#temps;
  }
  set currentTime(v: number) {
    this.#temps = v;
    this.#plusTard(() => this.dispatchEvent(new Event('seeking')));
  }
  get playbackRate() {
    return this.#vitesse;
  }
  set playbackRate(v: number) {
    this.#vitesse = v;
    this.#plusTard(() => this.dispatchEvent(new Event('ratechange')));
  }
  get joue() {
    return this.#marche !== undefined;
  }
  get entendu() {
    return this.joue && !this.muted;
  }
  setAttribute() {}
  removeAttribute() {
    this.#src = '';
  }
  #plusTard(faire: () => void) {
    setTimeout(faire, 1);
  }
  #refuser(nom: string) {
    const refus = this.#demandes.splice(0);
    this.#plusTard(() => refus.forEach((d) => d.non(new DOMException(nom, nom))));
  }
  #taire() {
    clearInterval(this.#marche);
    this.#marche = undefined;
  }

  load() {
    const celuiCi = ++this.#chargement;
    this.#taire();
    this.paused = true;
    this.#croitJouer = false;
    this.#refuser('AbortError');
    this.ended = this.#casse = false;
    this.#temps = this.readyState = 0;
    this.duration = Number.NaN;
    if (!this.#src) return;
    const illisible = unFois(monde.illisible);
    setTimeout(
      () => {
        if (celuiCi !== this.#chargement) return;
        if (illisible) {
          this.#casse = true;
          this.#refuser('NotSupportedError');
          this.dispatchEvent(new Event('error'));
          return;
        }
        this.readyState = 4;
        this.duration = monde.duree;
        this.dispatchEvent(new Event('loadedmetadata'));
        if (!this.paused) this.#partir();
      },
      entre(1, 400),
    );
  }

  play() {
    return new Promise<void>((oui, non) => {
      if (!this.#src || this.#casse) return non(new DOMException('', 'NotSupportedError'));
      this.#demandes.push({ oui, non });
      if (monde.appel) this.#retenu = true;
      else this.#jouer();
    });
  }
  #jouer() {
    this.#aReprendre = true;
    if (this.ended && this.#temps === this.duration) this.#temps = 0;
    this.ended = false;
    this.paused = false;
    this.#finFausse = unFois(monde.finFausse) ? 7 : Infinity;
    this.#plusTard(() => this.dispatchEvent(new Event('play')));
    if (this.readyState >= 3) this.#partir();
  }
  #partir() {
    // Asked to play one that it believes to be playing, the phone does nothing, and says yes.
    const rien = this.#croitJouer && !this.joue;
    this.#croitJouer = true;
    this.#lanceA = Date.now();
    setTimeout(() => {
      if (this.paused || this.readyState < 3) return;
      if (!rien) this.#marche ??= setInterval(() => this.#avancer(), 250);
      this.dispatchEvent(new Event('playing'));
      this.#demandes.splice(0).forEach((d) => d.oui());
    }, 1 + entre(0, monde.lent));
  }
  #avancer() {
    this.#temps = Math.min(this.duration, this.#temps + 0.25 * this.#vitesse);
    if ((this.#finFausse -= 0.25) <= 0) this.#temps = this.duration;
    this.dispatchEvent(new Event('timeupdate'));
    if (this.#temps < this.duration || !this.joue) return;
    this.#taire();
    this.#croitJouer = false;
    this.ended = this.paused = true;
    this.#refuser('AbortError');
    this.dispatchEvent(new Event('pause'));
    this.dispatchEvent(new Event('ended'));
  }
  pause() {
    this.#retenu = false;
    this.#croitJouer = false;
    if (this.paused) return;
    this.paused = true;
    this.#taire();
    // The news that it had started comes after the stop, and nothing corrects it.
    if (Date.now() - this.#lanceA < 20 && unFois(0.5))
      this.#plusTard(() => (this.#croitJouer ||= this.paused));
    this.#refuser('AbortError');
    this.#plusTard(() => this.dispatchEvent(new Event('pause')));
  }

  // The phone's own hand: not the « pause » and « play » that we call.
  couper() {
    if (this.paused) return;
    // A call in the very moment a recording starts is left aside.
    this.#lanceA = 0;
    FauxAudio.prototype.pause.call(this);
    this.#retenu = true;
  }
  rendre(laVoix: boolean) {
    if (this.#retenu && laVoix) this.#jouer();
    this.#retenu = false;
  }
  // As MediaElementSession::visibilityChanged() in WebKit.
  cacher() {
    if (this.entendu) return;
    const ignoree = this.#absences.some((x) => !x.ignoree);
    this.#absences.push({ ignoree });
    if (!ignoree) this.#aReprendre = !this.paused;
  }
  montrer() {
    if (this.entendu) return;
    const derniere = this.#absences.pop();
    if (!derniere || derniere.ignoree) return;
    if (this.#aReprendre && !this.ended && this.paused) this.#jouer();
    this.#aReprendre = false;
  }
}

const UNITES: Unite[] = [0, 1, 2, 3].map((bloc) => ({
  dit: 'Aaaa. Bbbb. Cccc.',
  phrases: ['Aaaa.', 'Bbbb.', 'Cccc.'].map((texte) => ({ bloc, titre: false, texte })),
}));

/** The recording's number is its weight: it is read back in the address. */
const charger = (i: number) =>
  new Promise<Morceau>((oui, non) => {
    const rate = unFois(monde.reseau);
    const repondre = () =>
      rate
        ? non(new PanneVoix('reseau'))
        : oui({ octets: new ArrayBuffer(100 + i), mots: [], duree: monde.duree });
    if (unFois(0.3)) queueMicrotask(repondre);
    else setTimeout(repondre, entre(1, 1500));
  });

const decrocher = () => {
  monde.appel = true;
  FauxAudio.tous.forEach((a) => a.couper());
};
const raccrocher = () => {
  const laVoix = unFois(0.6);
  monde.appel = false;
  FauxAudio.tous.forEach((a) => a.rendre(laVoix));
};

const partir = () => {
  monde.ailleurs = true;
  FauxAudio.tous.forEach((a) => a.cacher());
};
const revenir = () => {
  monde.ailleurs = false;
  FauxAudio.tous.forEach((a) => a.montrer());
};

/** Plays the drawn taps. Returns what went wrong, with the taps that led to it. */
const seance = async (tirage: number, appels: number, absences = 0): Promise<string[]> => {
  graine = tirage * 7919;
  FauxAudio.tous = [];
  const defauts: string[] = [];
  const gestes: string[] = [];
  // The next recording has begun by itself: is its beginning heard?
  let avant = 0;
  let debut = false;
  const l = new LecteurSeance(UNITES, charger, ({ unite, s, phase }) => {
    if (unite === avant + 1) debut = true;
    else if (unite !== avant) debut = false;
    avant = unite;
    if (!debut || phase !== 'lecture' || !s) return;
    debut = false;
    if (s > 0.5) defauts.push(`${s} s of recording ${unite} not heard : ${gestes.join(' ')}`);
  });
  const quiJoue = () => FauxAudio.tous.filter((a) => a.entendu);
  const verifier = (vrai: boolean, quoi: string) => {
    const { phase, unite } = l.instant;
    if (!vrai) defauts.push(`${quoi} (${phase}, ${unite}) : ${gestes.join(' ')}`);
  };
  const faire = (nom: string, geste: () => void) => {
    gestes.push(nom);
    debut = false;
    geste();
    debut = false;
  };
  // Loading, or between two recordings: soon over.
  const attendreLeCalme = async () => {
    await vi.advanceTimersByTimeAsync(9000);
    for (let n = 0; n < 12; n++) {
      const { phase } = l.instant;
      if (phase !== 'charge' && !(phase === 'lecture' && !quiJoue().length)) return;
      await vi.advanceTimersByTimeAsync(500);
    }
  };
  const HASARD: [number, string, () => void][] = [
    [9, 'button', () => l.basculer()],
    [2, 'play', () => l.jouer()],
    [2, 'pause', () => l.pause()],
    [2, '+15', () => l.decaler(15)],
    [2, '-15', () => l.decaler(-15)],
    [2, 'sentence', () => l.allerPhrase(Math.floor(entre(0, 12)))],
    [1, 'second', () => l.allerSeconde(entre(0, 110))],
    [1, 'speed', () => (l.vitesse = unFois(0.5) ? 1.5 : 1)],
  ];
  const auHasard = () => {
    let n = alea() * HASARD.reduce((a, [poids]) => a + poids, 0);
    const [, nom, geste] = HASARD.find(([poids]) => (n -= poids) < 0)!;
    faire(nom, geste);
  };

  l.jouer();
  void l.aller(0);
  for (let tour = 0; tour < 6 && !defauts.length; tour++) {
    for (let k = entre(1, 5); k > 0; k--) {
      if (unFois(absences)) monde.ailleurs ? faire('back', revenir) : faire('away', partir);
      else if (!unFois(appels)) auHasard();
      else if (monde.appel) faire('call-over', raccrocher);
      else faire('call', decrocher);
      const ms = Math.round(unFois(0.4) ? entre(0, 30) : entre(30, 1500));
      gestes.push(`${ms}ms`);
      await vi.advanceTimersByTimeAsync(ms);
      verifier(quiJoue().length <= 1, 'two voices');
    }
    if (monde.appel) faire('call-over', raccrocher);
    await attendreLeCalme();

    const { phase, unite, ecoule, total } = l.instant;
    const [voix] = quiJoue();
    verifier(phase !== 'charge', 'loads for ever');
    verifier(!!voix === (phase === 'lecture'), 'the voice and the screen disagree');
    verifier(l.ecoute === (phase === 'lecture'), 'waits for a voice that will not come');
    verifier(!voix || voix.src.startsWith(`blob:${100 + unite}:`), 'another recording');
    const lisent = FauxAudio.tous.filter((a) => a.joue);
    verifier(lisent.length <= 1, 'the one that waits plays');
    verifier(ecoule >= 0 && ecoule <= total, 'time');

    // The network is back, and the recordings are sound.
    const { reseau, illisible } = monde;
    Object.assign(monde, { reseau: 0, illisible: 0 });
    faire('last-tap', () => l.basculer());
    await attendreLeCalme();
    if (voix) verifier(!quiJoue().length && l.instant.phase === 'pause', '« pause » did not');
    else verifier(!!quiJoue().length || l.instant.phase === 'fin', '« play » did not');
    if (voix && monde.ailleurs) {
      faire('back', revenir);
      await vi.advanceTimersByTimeAsync(1500);
      verifier(!quiJoue().length && l.instant.phase === 'pause', 'spoke by itself');
    }
    Object.assign(monde, { reseau, illisible });
  }
  l.detruire();
  await vi.advanceTimersByTimeAsync(9000);
  verifier(!quiJoue().length, 'a voice after the end');
  return defauts;
};

describe('LecteurSeance, tapped at random', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('Audio', FauxAudio);
    let n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation((b) => `blob:${(b as Blob).size}:${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each([
    ['on a quiet day', {}, 0, 0],
    ['on a phone slow to start its sound', { lent: 900 }, 0, 0],
    ['on a network that fails', { lent: 100, reseau: 0.25 }, 0, 0],
    ['between phone calls', { lent: 100 }, 0.25, 0],
    ['when a recording is said to be over too early', { lent: 100, finFausse: 0.3 }, 0, 0],
    ['with recordings that do not open', { lent: 100, reseau: 0.1, illisible: 0.15 }, 0, 0],
    ['leaving the app and coming back', { lent: 100, duree: 8 }, 0.05, 0.4],
  ])('is never stuck %s', async (_, choses, appels, absences) => {
    for (let tirage = 1; tirage <= 60; tirage++) {
      Object.assign(monde, CALME, choses);
      expect(await seance(tirage, appels, absences)).toEqual([]);
    }
  });
});
