import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const telephone = vi.hoisted(() => ({ systeme: 'ios' }));
vi.mock('@/utils/misc', () => ({ getOSPlatform: () => telephone.systeme }));
vi.mock('@/services/tts/TTSData', () => ({ SILENCE_DATA: 'data:audio/mpeg;base64,' }));

import { fermerSilence, ouvrirSilence } from '@/utils/silence';

describe('the silent element', () => {
  let blobs: Blob[];

  beforeEach(() => {
    telephone.systeme = 'ios';
    blobs = [];
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
    URL.createObjectURL = vi.fn((b: Blob) => `blob:silence-${blobs.push(b)}`);
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(() => vi.restoreAllMocks());

  it('lasts a minute on an iPhone, so that it does not start over all the time', async () => {
    const silence = ouvrirSilence();
    expect(silence.loop).toBe(true);
    expect(silence.src).toBe('blob:silence-1');

    const octets = new Uint8Array(await blobs[0]!.arrayBuffer());
    const vue = new DataView(octets.buffer);
    const mot = (place: number) => String.fromCharCode(...octets.subarray(place, place + 4));
    expect([mot(0), mot(8), mot(12), mot(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(vue.getUint32(4, true)).toBe(octets.length - 8);
    const [parSeconde, donnees] = [vue.getUint32(28, true), vue.getUint32(40, true)];
    expect(donnees).toBe(octets.length - 44);
    expect(donnees / parSeconde).toBe(60);
    // Unsigned 8-bit samples: 128 is silence, 0 would be a loud click.
    expect(octets.subarray(44).every((o) => o === 128)).toBe(true);

    fermerSilence(silence);
    expect(URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:silence-1');
    expect(silence.hasAttribute('src')).toBe(false);
  });

  it('says it is a reading before any sound, for the locked screen to show its buttons', () => {
    const son = { type: 'auto' };
    Object.defineProperty(navigator, 'audioSession', { value: son, configurable: true });
    const types: string[] = [];
    const creer = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((nom: string) => {
      types.push(son.type);
      return creer(nom);
    });
    try {
      const silence = ouvrirSilence();
      expect(types).toEqual(['playback']);
      expect(son.type).toBe('playback');
      fermerSilence(silence);
      expect(son.type).toBe('auto');
    } finally {
      Reflect.deleteProperty(navigator, 'audioSession');
    }
  });

  it('goes back to the short one when the iPhone refuses the long one', () => {
    const silence = ouvrirSilence();
    silence.dispatchEvent(new Event('error'));
    expect(silence.src).toBe('data:audio/mpeg;base64,');
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });

  it('starts nothing again once closed', () => {
    const silence = ouvrirSilence();
    fermerSilence(silence);
    silence.dispatchEvent(new Event('error'));
    expect(silence.hasAttribute('src')).toBe(false);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it('stays the short one elsewhere', () => {
    telephone.systeme = 'android';
    const silence = ouvrirSilence();
    expect(silence.src).toBe('data:audio/mpeg;base64,');
    fermerSilence(silence);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });
});
