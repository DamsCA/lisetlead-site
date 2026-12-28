// The voice's sleep timer: any number of minutes, counted only while the voice
// reads, and set again at every listening until the reader turns it off.
// « On peut même pas choisir le temps qu'on veut. Et tout le temps je dois
// resélectionner à chaque fois » (owner, 28 Dec 2026).

export const SLEEP_OFF = 0;
export const SLEEP_CHAPTER_END = -1;

export const MIN_SLEEP_MINUTES = 1;
export const MAX_SLEEP_MINUTES = 300;

/** One tap for the usual lengths; the wheel gives all the others. */
export const SLEEP_PRESETS = [10, 15, 20, 30, 45, 60, 90, 120];

export const clampSleepMinutes = (minutes: number) =>
  Math.round(Math.min(MAX_SLEEP_MINUTES, Math.max(MIN_SLEEP_MINUTES, minutes || 0)));

export interface SleepState {
  /** When the voice stops, while it reads; 0 otherwise. */
  deadline: number;
  /** What is left to count, while the voice is paused; 0 otherwise. */
  leftMs: number;
}

/** What is left before the voice stops, in ms; 0 when nothing is counted. */
export const sleepLeft = ({ deadline, leftMs }: SleepState, now = Date.now()) =>
  deadline ? Math.max(0, deadline - now) : leftMs;

/** "24:10", "1:05:00". */
export const formatCountdown = (ms: number) => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

export class SleepTimer {
  #deadline = 0;
  #leftMs = 0;
  #handle: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly onEnd: () => void,
    private readonly onChange: (state: SleepState) => void = () => {},
  ) {}

  get armed() {
    return this.#deadline > 0 || this.#leftMs > 0;
  }

  /** So many minutes from now (0: none), counted at once if the voice reads. */
  set(minutes: number, reading: boolean) {
    this.#unschedule();
    this.#deadline = 0;
    this.#leftMs = Math.max(0, minutes) * 60_000;
    if (reading && this.#leftMs) this.run();
    else this.#tell();
  }

  /** The voice reads: what is left is counted. */
  run() {
    if (this.#deadline || !this.#leftMs) return;
    this.#deadline = Date.now() + this.#leftMs;
    this.#leftMs = 0;
    this.#schedule();
    this.#tell();
  }

  /** The voice is paused: what is left waits for it. */
  pause() {
    if (!this.#deadline) return;
    this.#unschedule();
    this.#leftMs = Math.max(1, this.#deadline - Date.now());
    this.#deadline = 0;
    this.#tell();
  }

  /** A few more minutes, for this listening only. */
  add(minutes: number) {
    if (this.#deadline) {
      this.#deadline += minutes * 60_000;
      this.#schedule();
    } else if (this.#leftMs) {
      this.#leftMs += minutes * 60_000;
    }
    this.#tell();
  }

  /** Asked at every sentence: a phone holds its timers back once its screen is off. */
  check() {
    if (this.#deadline && Date.now() >= this.#deadline) this.#end();
  }

  clear() {
    const wasArmed = this.armed;
    this.#unschedule();
    this.#deadline = 0;
    this.#leftMs = 0;
    if (wasArmed) this.#tell();
  }

  #end() {
    this.clear();
    this.onEnd();
  }

  #schedule() {
    this.#unschedule();
    this.#handle = setTimeout(() => this.#end(), Math.max(0, this.#deadline - Date.now()));
  }

  #unschedule() {
    if (this.#handle) clearTimeout(this.#handle);
    this.#handle = null;
  }

  #tell() {
    this.onChange({ deadline: this.#deadline, leftMs: this.#leftMs });
  }
}
