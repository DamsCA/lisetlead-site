import { debutsPhrases, dureeEstimee, phraseA, type Unite } from '@/libs/ouiread/mois/texte';
import { donnerLaParole, suivreLaFin, surDemande } from '@/utils/parole';
import { type Morceau, type Panne, PanneVoix } from './voixSeance';

// Plays a session, recording after recording, on two audio elements: while one
// plays, the other already holds what follows and starts inside the « ended »
// event. No timer between two recordings: with the phone locked, timers sleep
// (the reader's voice works the same way, services/tts/FishAudioTTSClient.ts).

export type Phase = 'charge' | 'lecture' | 'pause' | 'fin' | 'panne';

export interface Instant {
  phase: Phase;
  unite: number;
  /** Seconds into the recording being played. */
  s: number;
  /** Sentence being read, counted over the whole session. */
  phrase: number;
  /** Seconds heard and in all, estimated until every recording is here. */
  ecoule: number;
  total: number;
  panne: Panne | null;
}

/** The recording is there: a phone that has not answered by then is on a call. */
const SANS_REPONSE_MS = 8000;

type Cote = 0 | 1;
const autre = (c: Cote): Cote => (c === 0 ? 1 : 0);

export class LecteurSeance {
  #unites: Unite[];
  #charger: (index: number) => Promise<Morceau>;
  #dire: (i: Instant) => void;
  #platines: [HTMLAudioElement, HTMLAudioElement];
  /** Which recording each element holds; -1 for none. */
  #pose: [number, number] = [-1, -1];
  #urls: [string | null, string | null] = [null, null];
  #cote: Cote = 0;
  #unite = 0;
  #s = 0;
  #phase: Phase = 'pause';
  #panne: Panne | null = null;
  /** The reader wants to hear: kept through the loading between two recordings. */
  #voulu = false;
  /** The sound was asked for since the last jump: a pause has nothing left to wait for. */
  #lance = false;
  /** The recording whose missing end was already asked for again; -1 for none. */
  #repris = -1;
  /** A jump makes everything started before it void. */
  #jeton = 0;
  #vitesse = 1;
  #durees: number[];
  #debuts: number[][];
  /** Index of each recording's first sentence over the session. */
  #premiere: number[];

  constructor(
    unites: Unite[],
    charger: (index: number) => Promise<Morceau>,
    dire: (i: Instant) => void,
  ) {
    this.#unites = unites;
    this.#charger = charger;
    this.#dire = dire;
    this.#durees = unites.map(dureeEstimee);
    this.#debuts = unites.map((u, i) => debutsPhrases(u, [], this.#durees[i]!));
    let n = 0;
    this.#premiere = unites.map((u) => {
      const avant = n;
      n += u.phrases.length;
      return avant;
    });
    this.#platines = [this.#platine(0), this.#platine(1)];
    this.#tour(0);
  }

  /** The element that reads from now on; the other one waits. */
  #tour(cote: Cote) {
    this.#cote = cote;
    donnerLaParole(this.#platines[cote], this.#platines[autre(cote)]);
  }

  #platine(cote: Cote) {
    const a = new Audio();
    a.preload = 'auto';
    a.setAttribute('x-webkit-airplay', 'deny');
    surDemande(a);
    a.addEventListener('timeupdate', () => {
      if (cote !== this.#cote || this.#phase !== 'lecture') return;
      this.#s = a.currentTime;
      this.#annoncer();
    });
    a.addEventListener('playing', () => {
      if (cote !== this.#cote) return;
      // Playing without us: the call is over, the phone gives the voice back.
      if (!this.#voulu) {
        if (a.paused) return;
        this.#voulu = true;
      }
      this.#passer('lecture');
    });
    // A call, another app, the headphones pulled out: the phone paused us.
    a.addEventListener('pause', () => {
      if (cote !== this.#cote || this.#phase !== 'lecture' || a.ended) return;
      this.#voulu = false;
      this.#passer('pause');
    });
    const finReelle = suivreLaFin(a);
    a.addEventListener('ended', () => {
      if (cote !== this.#cote || !this.#voulu) return;
      const atteint = finReelle();
      if (atteint !== null && this.#repris !== this.#unite) {
        this.#repris = this.#unite;
        void this.aller(this.#unite, Math.max(0, atteint - 1));
      } else this.#suivante();
    });
    a.addEventListener('error', () => {
      if (!a.src) return;
      // Asked for again when its turn comes, or right away if it was being read.
      this.#pose[cote] = -1;
      if (cote === this.#cote && this.#phase === 'lecture') void this.aller(this.#unite, this.#s);
    });
    return a;
  }

  get instant(): Instant {
    const avant = this.#durees.slice(0, this.#unite).reduce((a, b) => a + b, 0);
    const total = this.#durees.reduce((a, b) => a + b, 0);
    return {
      phase: this.#phase,
      unite: this.#unite,
      s: this.#s,
      phrase:
        (this.#premiere[this.#unite] ?? 0) + phraseA(this.#debuts[this.#unite] ?? [0], this.#s),
      ecoule: this.#phase === 'fin' ? total : Math.min(total, avant + this.#s),
      total,
      panne: this.#panne,
    };
  }

  #annoncer() {
    this.#dire(this.instant);
  }

  #passer(phase: Phase, panne: Panne | null = null) {
    this.#phase = phase;
    this.#panne = panne;
    this.#annoncer();
  }

  /** The true length of a recording, known once it is fetched. */
  noterDuree(index: number, duree: number) {
    if (this.#durees[index] === undefined || !(duree > 0)) return;
    this.#durees[index] = duree;
    this.#annoncer();
  }

  /** Puts a recording on an element. False when a jump made it void meanwhile. */
  async #poser(index: number, cote: Cote, jeton: number): Promise<boolean> {
    if (this.#pose[cote] === index) return true;
    const morceau = await this.#charger(index);
    if (jeton !== this.#jeton) return false;
    this.#durees[index] = morceau.duree;
    this.#debuts[index] = debutsPhrases(this.#unites[index]!, morceau.mots, morceau.duree);
    const ancienne = this.#urls[cote];
    const url = URL.createObjectURL(new Blob([morceau.octets], { type: 'audio/mpeg' }));
    this.#urls[cote] = url;
    this.#pose[cote] = index;
    const a = this.#platines[cote];
    a.src = url;
    a.defaultPlaybackRate = this.#vitesse;
    a.playbackRate = this.#vitesse;
    a.load();
    if (ancienne) URL.revokeObjectURL(ancienne);
    return true;
  }

  async #lancer(cote: Cote, jeton: number) {
    const a = this.#platines[cote];
    a.playbackRate = this.#vitesse;
    this.#lance = true;
    const rendre = () => {
      if (jeton !== this.#jeton || !this.#voulu) return;
      this.#voulu = false;
      this.#passer('pause');
    };
    // During a call the phone neither plays nor refuses. If it gives the voice back
    // afterwards, « playing » says so.
    const attente = setTimeout(rendre, SANS_REPONSE_MS);
    try {
      await a.play();
    } catch (e) {
      if (jeton !== this.#jeton || !this.#voulu) return;
      // Refused without a tap, or cut by a pause: the button is there to go on.
      this.#voulu = false;
      this.#passer('pause');
      if ((e as DOMException)?.name === 'NotSupportedError') this.#pose[cote] = -1;
    } finally {
      clearTimeout(attente);
    }
  }

  #preparerSuite(jeton: number) {
    const i = this.#unite + 1;
    if (i >= this.#unites.length) return;
    const cote = autre(this.#cote);
    const a = this.#platines[cote];
    // Held since the reader went back from it: it will be read from its beginning.
    if (this.#pose[cote] === i && a.currentTime) a.currentTime = 0;
    // A failure here says nothing: it is asked again when its turn comes.
    void this.#poser(i, cote, jeton).catch(() => {});
  }

  #suivante() {
    this.#repris = -1;
    const i = this.#unite + 1;
    if (i >= this.#unites.length) {
      this.#voulu = false;
      this.#s = this.#durees[this.#unite]!;
      this.#passer('fin');
      return;
    }
    const cote = autre(this.#cote);
    if (this.#pose[cote] !== i) {
      void this.aller(i, 0);
      return;
    }
    const jeton = ++this.#jeton;
    this.#tour(cote);
    this.#unite = i;
    this.#s = 0;
    void this.#lancer(cote, jeton);
    this.#annoncer();
    this.#preparerSuite(jeton);
  }

  /** Goes to a second of a recording, or to one of its sentences, and plays it if the reader was listening. */
  async aller(unite: number, s = 0, phrase = 0): Promise<void> {
    const jeton = ++this.#jeton;
    this.#phase = 'charge';
    this.#lance = false;
    this.#panne = null;
    for (const a of this.#platines) a.pause();
    this.#unite = Math.max(0, Math.min(unite, this.#unites.length - 1));
    // Not fetched yet: the sentence's place is only estimated.
    this.#s = Math.max(0, (phrase && this.#debuts[this.#unite]![phrase]) || s);
    this.#annoncer();
    const tenu = this.#pose.indexOf(this.#unite) as Cote | -1;
    const cote: Cote = tenu === -1 ? this.#cote : tenu;
    try {
      if (!(await this.#poser(this.#unite, cote, jeton))) return;
    } catch (e) {
      if (jeton !== this.#jeton) return;
      this.#voulu = false;
      this.#passer('panne', e instanceof PanneVoix ? e.panne : 'reseau');
      return;
    }
    this.#tour(cote);
    if (phrase) this.#s = this.#debuts[this.#unite]![phrase] ?? this.#s;
    const a = this.#platines[cote];
    if (a.readyState < 1) {
      await new Promise<void>((oui) => {
        const t = setTimeout(oui, 3000);
        a.addEventListener(
          'loadedmetadata',
          () => {
            clearTimeout(t);
            oui();
          },
          { once: true },
        );
      });
      if (jeton !== this.#jeton) return;
    }
    if (Number.isFinite(a.duration) && a.duration > 0) this.#durees[this.#unite] = a.duration;
    this.#s = Math.min(this.#s, Math.max(0, this.#durees[this.#unite]! - 0.3));
    if (Math.abs(a.currentTime - this.#s) > 0.05) a.currentTime = this.#s;
    this.#preparerSuite(jeton);
    if (this.#voulu) await this.#lancer(cote, jeton);
    else this.#passer('pause');
  }

  jouer() {
    this.#voulu = true;
    if (this.#phase === 'lecture' || this.#phase === 'charge') return;
    if (this.#phase === 'fin') void this.aller(0, 0);
    else if (this.#phase === 'pause' && this.#pose[this.#cote] === this.#unite) {
      void this.#lancer(this.#cote, this.#jeton);
    } else {
      // The voice had not come: again from the start of the sentence.
      const phrase = phraseA(this.#debuts[this.#unite]!, this.#s);
      void this.aller(this.#unite, this.#s, phrase);
    }
  }

  pause() {
    this.#voulu = false;
    const enCharge = this.#phase === 'charge';
    for (const a of this.#platines) a.pause();
    // Left « loading » once the sound was asked for, the button started nothing more.
    if (this.#phase === 'lecture' || enCharge) {
      this.#passer(enCharge && !this.#lance ? 'charge' : 'pause');
    }
  }

  basculer() {
    // At rest though wanted, the phone has not answered yet (a call): the button says « play ».
    if (this.#voulu && this.#phase !== 'pause') this.pause();
    else this.jouer();
  }

  /** Is the reader listening, or waiting for the voice? */
  get ecoute() {
    return this.#voulu;
  }

  /** A number of seconds back or forward, across recordings. */
  decaler(delta: number) {
    this.allerSeconde(this.instant.ecoule + delta);
  }

  /** A second of the whole session. */
  allerSeconde(seconde: number) {
    let reste = Math.max(0, seconde);
    let i = 0;
    while (i < this.#unites.length - 1 && reste >= this.#durees[i]!) reste -= this.#durees[i++]!;
    if (i === this.#unite && this.#pose[this.#cote] === i && this.#phase !== 'charge') {
      this.#s = Math.min(reste, Math.max(0, this.#durees[i]! - 0.3));
      this.#platines[this.#cote].currentTime = this.#s;
      if (this.#phase === 'fin') this.#passer('pause');
      else this.#annoncer();
    } else void this.aller(i, reste);
  }

  /** The start of a sentence, counted over the session, and plays from there. */
  allerPhrase(phrase: number) {
    let i = this.#premiere.length - 1;
    while (i > 0 && this.#premiere[i]! > phrase) i--;
    this.#voulu = true;
    void this.aller(i, 0, phrase - this.#premiere[i]!);
  }

  set vitesse(v: number) {
    this.#vitesse = v;
    for (const a of this.#platines) {
      a.defaultPlaybackRate = v;
      a.playbackRate = v;
    }
  }

  detruire() {
    this.#jeton++;
    this.#voulu = false;
    this.#dire = () => {};
    this.#platines.forEach((a, i) => {
      a.pause();
      a.removeAttribute('src');
      a.load();
      const url = this.#urls[i as Cote];
      if (url) URL.revokeObjectURL(url);
    });
    this.#urls = [null, null];
    this.#pose = [-1, -1];
  }
}
