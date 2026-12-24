import { SILENCE_DATA } from '@/services/tts/TTSData';
import { getOSPlatform } from './misc';
import { surDemande } from './parole';

// A silent element that loops keeps the phone's sound open between two recordings, for
// the reader's voice and for the guided month.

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

/**
 * An iPhone must hear that this is a reading before the first sound. Left to guess, the web
 * view opens the sound as one that mixes with the others, and changes its mind a moment
 * later, once the first recording has loaded (18 starts out of 18, simulated iPhone, 23 Dec
 * 2026). iOS gives the locked screen's buttons to a sound that opens as a reading: a real
 * iPhone logs « [MediaPlayback] [NonMixable] going active NowPlayingApp:YES »
 * (github.com/bookorbit/bookorbit-ios-support/issues/29).
 */
const annoncer = (type: 'playback' | 'auto') => {
  const son = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (son) son.type = type;
};

export const ouvrirSilence = (): HTMLAudioElement => {
  annoncer('playback');
  const silence = document.createElement('audio');
  silence.setAttribute('x-webkit-airplay', 'deny');
  silence.preload = 'auto';
  silence.loop = true;
  surDemande(silence);
  if (getOSPlatform() !== 'ios') {
    silence.src = SILENCE_DATA;
    return silence;
  }
  const url = URL.createObjectURL(silenceDuneMinute());
  silence.src = url;
  // Refused by an older system: the short one, as before.
  silence.addEventListener('error', () => {
    if (silence.src !== url) return;
    URL.revokeObjectURL(url);
    silence.src = SILENCE_DATA;
    void silence.play().catch(() => {});
  });
  return silence;
};

export const fermerSilence = (silence: HTMLAudioElement) => {
  const url = silence.src;
  silence.pause();
  silence.removeAttribute('src');
  silence.load();
  if (url.startsWith('blob:')) URL.revokeObjectURL(url);
  annoncer('auto');
};
