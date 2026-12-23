import { getMediaSession, TauriMediaSession } from '@/libs/mediaSession';
import { invokeUseBackgroundAudio } from '@/utils/bridge';
import { fetchImageAsBase64 } from '@/utils/image';
import { getOSPlatform } from '@/utils/misc';
import { fermerSilence, ouvrirSilence } from '@/utils/silence';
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

const auPlus = (faire: Promise<void>, ms: number): Promise<void> =>
  Promise.race([faire.catch(() => {}), new Promise<void>((oui) => setTimeout(oui, ms))]);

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
  #ouvert = false;
  /** An iPhone that keeps the app awake for the voice (native: SoundKeeper.swift). */
  #garde = false;
  #lit = true;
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
      if (getOSPlatform() === 'ios') {
        await invokeUseBackgroundAudio({ enabled: true }).catch(() => {});
        if (!this.#ouvert) return;
        this.#garde = true;
      }
      this.#silence = ouvrirSilence();
      void this.#silence.play().catch(() => {});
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

  /**
   * The iPhone stays awake for a voice that reads, not for one paused long ago. And the
   * silence stops with the voice: left alone, it is a sound that plays, and the locked
   * screen's button said « pause » again, ten seconds into a pause, to nobody.
   */
  #garder(lit: boolean) {
    if (!this.#garde || lit === this.#lit) return;
    this.#lit = lit;
    void invokeUseBackgroundAudio({ enabled: true, reading: lit }).catch(() => {});
    if (lit) void this.#silence?.play().catch(() => {});
    else this.#silence?.pause();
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
    if (this.#silence) fermerSilence(this.#silence);
    this.#silence = null;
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
