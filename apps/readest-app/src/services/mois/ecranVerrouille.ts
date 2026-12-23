import { getMediaSession, TauriMediaSession } from '@/libs/mediaSession';
import { SILENCE_DATA } from '@/services/tts';
import { invokeUseBackgroundAudio } from '@/utils/bridge';
import { fetchImageAsBase64 } from '@/utils/image';
import { getOSPlatform } from '@/utils/misc';
import { isTauriAppPlatform } from '@/services/environment';

// The session goes on with the phone locked, and its buttons show there: the same
// means as the reader's voice (app/reader/hooks/useTTSMediaSession.ts): a silent
// element keeps the sound open between two recordings, Android runs our own
// service, the iPhone shows the page's media session.

export interface Commandes {
  jouer: () => void;
  pause: () => void;
  reculer: () => void;
  avancer: () => void;
}

type Etat = [lecture: boolean, position: number, duree: number, vitesse: number];

/** The voice does not wait longer than this for the phone to be ready. */
const ATTENTE_MS = 800;
/** Nor does the next step, for a phone that never answers. */
const SANS_REPONSE_MS = 1500;
/** Paused for longer than this, the iPhone may go to sleep. */
const PAUSE_LONGUE_MS = 10 * 60_000;

const auPlus = (faire: Promise<void>, ms: number): Promise<void> =>
  Promise.race([faire.catch(() => {}), new Promise<void>((oui) => setTimeout(oui, ms))]);

/**
 * A minute of silence (WAV, 8 kHz, 8 bits), for the iPhone. The usual one lasts a sixth
 * of a second: it starts over several times a second for as long as the voice reads, and
 * each time the iPhone stops, rewinds and starts its whole player.
 */
const silenceDuneMinute = (): Blob => {
  const hz = 8000;
  const donnees = 60 * hz;
  const octets = new Uint8Array(44 + donnees).fill(128);
  const vue = new DataView(octets.buffer);
  const mot = (place: number, texte: string) => {
    for (let i = 0; i < texte.length; i++) octets[place + i] = texte.charCodeAt(i);
  };
  mot(0, 'RIFF');
  vue.setUint32(4, 36 + donnees, true);
  mot(8, 'WAVEfmt ');
  vue.setUint32(16, 16, true);
  vue.setUint16(20, 1, true); // PCM
  vue.setUint16(22, 1, true); // one channel
  vue.setUint32(24, hz, true);
  vue.setUint32(28, hz, true); // bytes per second
  vue.setUint16(32, 1, true); // bytes per sample
  vue.setUint16(34, 8, true); // bits per sample
  mot(36, 'data');
  vue.setUint32(40, donnees, true);
  return new Blob([octets], { type: 'audio/wav' });
};

// One after the other, from a session to the next: a service opened after the
// word to close it would stay on for good.
let suite: Promise<void> = Promise.resolve();
const aLaSuite = (faire: () => Promise<void>) => {
  suite = auPlus(suite.then(faire), SANS_REPONSE_MS);
  return suite;
};

export class EcranVerrouille {
  #session: TauriMediaSession | MediaSession | null = null;
  #silence: HTMLAudioElement | null = null;
  #urlSilence: string | null = null;
  #ouvert = false;
  /** An iPhone that keeps the app awake for the voice (native: SoundKeeper.swift). */
  #garde = false;
  #lit = true;
  #repos: ReturnType<typeof setTimeout> | undefined;
  /** The phone is set: only then may it hear about the playback. */
  #pret = false;
  #dernier: Etat | null = null;
  #titre: { title: string; artist: string; album: string; artwork: string };
  #commandes: Commandes;

  constructor(
    titre: { title: string; artist: string; album: string; artwork: string },
    commandes: Commandes,
  ) {
    this.#titre = titre;
    this.#commandes = commandes;
  }

  /**
   * At the first « play ». Resolves when the voice may start: the phone is set
   * first and the voice comes after, in the reader's order (useTTSControl.ts).
   */
  async ouvrir(): Promise<void> {
    if (this.#ouvert) return;
    this.#ouvert = true;
    await auPlus(
      aLaSuite(() => this.#preparer()),
      ATTENTE_MS,
    );
  }

  async #preparer() {
    if (!this.#ouvert) return;
    if (isTauriAppPlatform()) {
      const iphone = getOSPlatform() === 'ios';
      if (iphone) {
        await invokeUseBackgroundAudio({ enabled: true }).catch(() => {});
        if (!this.#ouvert) return;
        this.#garde = true;
      }
      const silence = document.createElement('audio');
      silence.setAttribute('x-webkit-airplay', 'deny');
      silence.preload = 'auto';
      silence.loop = true;
      if (iphone) {
        this.#urlSilence = URL.createObjectURL(silenceDuneMinute());
        silence.src = this.#urlSilence;
        // Refused by an older system: the short one, as before.
        silence.addEventListener(
          'error',
          () => {
            if (this.#silence !== silence) return;
            silence.src = SILENCE_DATA;
            void silence.play().catch(() => {});
          },
          { once: true },
        );
      } else silence.src = SILENCE_DATA;
      this.#silence = silence;
      void silence.play().catch(() => {});
      if (this.#dernier) this.#garder(this.#dernier[0]);
    }
    const session = getMediaSession();
    if (!session) return;
    this.#session = session;
    const { jouer, pause, reculer, avancer } = this.#commandes;
    const actions: Array<[MediaSessionAction, () => void]> = [
      ['play', jouer],
      ['pause', pause],
      ['seekbackward', reculer],
      ['seekforward', avancer],
      ['previoustrack', reculer],
      ['nexttrack', avancer],
    ];
    for (const [action, faire] of actions) {
      try {
        session.setActionHandler(action, faire);
      } catch {
        // An older system without that button.
      }
    }
    if (session instanceof TauriMediaSession) {
      await session.setActive({
        active: true,
        keepAppInForeground: false,
        notificationTitle: this.#titre.title,
        notificationText: this.#titre.album,
        foregroundServiceTitle: this.#titre.title,
        foregroundServiceText: this.#titre.album,
        pagePlaysAudio: true,
      });
      void this.#montrerTitre(session);
    }
    // Any word about the playback creates Android's service: said before
    // « pagePlaysAudio » is known, the service would take the audio focus, and the
    // voice would stop a second after it began.
    this.#pret = true;
    if (this.#dernier) this.dire(...this.#dernier);
  }

  async #montrerTitre(session: TauriMediaSession) {
    const artwork = await fetchImageAsBase64(this.#titre.artwork).catch(() => '');
    if (this.#ouvert) await session.updateMetadata({ ...this.#titre, artwork });
  }

  /** The iPhone stays awake for a voice that reads, not for one paused long ago. */
  #garder(lit: boolean) {
    if (!this.#garde || lit === this.#lit) return;
    this.#lit = lit;
    void invokeUseBackgroundAudio({ enabled: true, reading: lit }).catch(() => {});
    clearTimeout(this.#repos);
    // Only if it stopped: a « play » for nothing would put it before the voice, and the
    // headphones' button pauses or plays according to the first of the two.
    if (lit) {
      if (this.#silence?.paused) void this.#silence.play().catch(() => {});
    } else this.#repos = setTimeout(() => this.#silence?.pause(), PAUSE_LONGUE_MS);
  }

  dire(...etat: Etat) {
    if (!this.#ouvert) return;
    this.#dernier = etat;
    this.#garder(etat[0]);
    const session = this.#session;
    if (!session || !this.#pret) return;
    const [lecture, position, duree, vitesse] = etat;
    if (session instanceof TauriMediaSession) {
      void session.updatePlaybackState({
        playing: lecture,
        position: Math.round(position * 1000),
        duration: Math.round(duree * 1000),
      });
      return;
    }
    if (!session.metadata) {
      const { title, artist, album, artwork } = this.#titre;
      session.metadata = new MediaMetadata({ title, artist, album, artwork: [{ src: artwork }] });
    }
    session.playbackState = lecture ? 'playing' : 'paused';
    try {
      session.setPositionState?.({
        duration: Math.max(duree, position),
        position,
        playbackRate: vitesse,
      });
    } catch {
      // Refused values: the bar is only for show.
    }
  }

  async fermer(): Promise<void> {
    if (!this.#ouvert) return;
    this.#ouvert = false;
    this.#garde = false;
    this.#lit = true;
    clearTimeout(this.#repos);
    if (this.#silence) {
      this.#silence.pause();
      const silence = this.#silence;
      this.#silence = null;
      silence.removeAttribute('src');
      silence.load();
    }
    if (this.#urlSilence) URL.revokeObjectURL(this.#urlSilence);
    this.#urlSilence = null;
    await aLaSuite(() => this.#rendre());
  }

  async #rendre() {
    const session = this.#session;
    this.#session = null;
    this.#pret = false;
    this.#dernier = null;
    if (session instanceof TauriMediaSession) {
      await session.setActive({ active: false, keepAppInForeground: false });
    } else if (session) {
      session.playbackState = 'none';
      session.metadata = null;
      for (const action of [
        'play',
        'pause',
        'seekbackward',
        'seekforward',
        'previoustrack',
        'nexttrack',
      ] as MediaSessionAction[]) {
        try {
          session.setActionHandler(action, null);
        } catch {
          // Never set on this system.
        }
      }
    }
    if (isTauriAppPlatform() && getOSPlatform() === 'ios') {
      await invokeUseBackgroundAudio({ enabled: false }).catch(() => {});
    }
  }
}
