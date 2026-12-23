import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock('@tauri-apps/api/core', () => ({
  invoke,
  addPluginListener: async () => ({ unregister: async () => {} }),
}));
vi.mock('@/services/environment', () => ({ isTauriAppPlatform: () => true }));
vi.mock('@/services/tts', () => ({ SILENCE_DATA: 'data:audio/mpeg;base64,' }));
vi.mock('@/utils/bridge', () => ({ invokeUseBackgroundAudio: async () => {} }));
vi.mock('@/utils/image', () => ({ fetchImageAsBase64: async () => 'image' }));
vi.mock('@/utils/misc', () => ({ getOSPlatform: () => 'android' }));

import { EcranVerrouille } from '@/services/mois/ecranVerrouille';

const rien = () => {};

describe('EcranVerrouille on Android', () => {
  beforeEach(() => {
    invoke.mockClear();
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(rien);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(rien);
  });
  afterEach(() => vi.restoreAllMocks());

  const nouveau = () =>
    new EcranVerrouille(
      { title: 'Séance 1', artist: 'Lis et Lead', album: 'Le livre', artwork: '/c.jpg' },
      { jouer: rien, pause: rien, reculer: rien, avancer: rien },
    );

  it('leaves the audio focus to the page, which plays the voice', async () => {
    const verrou = nouveau();
    await verrou.ouvrir();
    // Without it the service takes the focus, and Android pauses the voice a
    // second after it began (seen on the Android 14 emulator, 1.1.14).
    expect(invoke).toHaveBeenCalledWith('plugin:native-tts|set_media_session_active', {
      payload: expect.objectContaining({ active: true, pagePlaysAudio: true }),
    });
    await verrou.fermer();
    expect(invoke).toHaveBeenLastCalledWith('plugin:native-tts|set_media_session_active', {
      payload: expect.objectContaining({ active: false }),
    });
  });

  it('says nothing to the service before it is opened that way', async () => {
    const verrou = nouveau();
    const ouverture = verrou.ouvrir();
    verrou.dire(true, 0.2, 500, 1); // The voice is quicker than the service.
    expect(invoke).not.toHaveBeenCalled();
    await ouverture;
    const appels = invoke.mock.calls as unknown as [string, unknown][];
    expect(appels[0]![0]).toBe('plugin:native-tts|set_media_session_active');
    expect(appels[1]).toEqual([
      'plugin:native-tts|update_media_session_state',
      { payload: { playing: true, position: 200, duration: 500_000 } },
    ]);
  });
});
