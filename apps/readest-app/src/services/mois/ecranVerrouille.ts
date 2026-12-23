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

export class EcranVerrouille {
  #session: TauriMediaSession | MediaSession | null = null;
  #silence: HTMLAudioElement | null = null;
  #ouvert = false;
  /** Android's service is asked for: only then may it hear about the playback. */
  #pret = false;
  #dernier: Parameters<EcranVerrouille['dire']> | null = null;
  #titre: { title: string; artist: string; album: string; artwork: string };
  #commandes: Commandes;

  constructor(
    titre: { title: string; artist: string; album: string; artwork: string },
    commandes: Commandes,
  ) {
    this.#titre = titre;
    this.#commandes = commandes;
  }

  /** At the first « play », inside the tap: an iPhone asks for one. */
  async ouvrir() {
    if (this.#ouvert) return;
    this.#ouvert = true;
    const telephone = isTauriAppPlatform();
    if (telephone) {
      const silence = document.createElement('audio');
      silence.setAttribute('x-webkit-airplay', 'deny');
      silence.preload = 'auto';
      silence.loop = true;
      silence.src = SILENCE_DATA;
      this.#silence = silence;
      void silence.play().catch(() => {});
      if (getOSPlatform() === 'ios') {
        void invokeUseBackgroundAudio({ enabled: true }).catch(() => {});
      }
    }
    const session = getMediaSession();
    this.#session = session;
    if (!session) return;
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
      this.#pret = true;
      if (this.#dernier) this.dire(...this.#dernier);
      const artwork = await fetchImageAsBase64(this.#titre.artwork).catch(() => '');
      if (this.#ouvert) await session.updateMetadata({ ...this.#titre, artwork });
    }
  }

  dire(lecture: boolean, position: number, duree: number, vitesse: number) {
    const session = this.#session;
    if (!this.#ouvert || !session) return;
    if (session instanceof TauriMediaSession) {
      // Any word to the service creates it: before « pagePlaysAudio » is known, it
      // would take the audio focus, and the voice would stop.
      this.#dernier = [lecture, position, duree, vitesse];
      if (!this.#pret) return;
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

  async fermer() {
    if (!this.#ouvert) return;
    this.#ouvert = false;
    this.#pret = false;
    this.#dernier = null;
    const session = this.#session;
    this.#session = null;
    if (this.#silence) {
      this.#silence.pause();
      this.#silence.removeAttribute('src');
      this.#silence.load();
      this.#silence = null;
    }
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
