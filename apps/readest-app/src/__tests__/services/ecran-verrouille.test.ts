import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn(async () => undefined));
const telephone = vi.hoisted(() => ({ systeme: 'android' }));
const garder = vi.hoisted(() => vi.fn(async (_: { enabled: boolean; reading?: boolean }) => {}));
vi.mock('@tauri-apps/api/core', () => ({
  invoke,
  addPluginListener: async () => ({ unregister: async () => {} }),
}));
vi.mock('@/services/environment', () => ({ isTauriAppPlatform: () => true }));
vi.mock('@/services/tts', () => ({ SILENCE_DATA: 'data:audio/mpeg;base64,' }));
vi.mock('@/utils/bridge', () => ({ invokeUseBackgroundAudio: garder }));
vi.mock('@/utils/image', () => ({ fetchImageAsBase64: async () => 'image' }));
vi.mock('@/utils/misc', () => ({ getOSPlatform: () => telephone.systeme }));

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
    verrou.dire(false, 1, 500, 1);
    await verrou.fermer();
    expect(invoke).toHaveBeenLastCalledWith('plugin:native-tts|set_media_session_active', {
      payload: expect.objectContaining({ active: false }),
    });
    expect(garder).not.toHaveBeenCalled(); // The iPhone's own.
  });

  const appels = () =>
    invoke.mock.calls as unknown as [string, { payload: { active?: boolean } }][];

  it('says nothing to the service before it is opened that way', async () => {
    const verrou = nouveau();
    const ouverture = verrou.ouvrir();
    verrou.dire(true, 0.2, 500, 1); // The voice is quicker than the service.
    expect(invoke).not.toHaveBeenCalled();
    await ouverture;
    expect(appels()[0]![0]).toBe('plugin:native-tts|set_media_session_active');
    expect(appels()[1]).toEqual([
      'plugin:native-tts|update_media_session_state',
      { payload: { playing: true, position: 200, duration: 500_000 } },
    ]);
    await verrou.fermer();
  });

  const services = () =>
    appels()
      .filter(([commande]) => commande.endsWith('set_media_session_active'))
      .map(([, { payload }]) => payload.active);

  it('closes and opens in order when a session is left for another at once', async () => {
    invoke.mockImplementation(() => new Promise((oui) => setTimeout(oui, 20)));
    const [une, deux] = [nouveau(), nouveau()];
    void une.ouvrir();
    await vi.waitFor(() => expect(services()).toEqual([true]));
    void une.fermer(); // « Back » before the phone has answered.
    await deux.ouvrir(); // And another session at once.
    expect(services()).toEqual([true, false, true]);
    await deux.fermer();
    expect(services()).toEqual([true, false, true, false]);
    invoke.mockImplementation(async () => undefined);
  });

  it('opens nothing for a session already left', async () => {
    const verrou = nouveau();
    void verrou.ouvrir();
    await verrou.fermer();
    expect(services()).not.toContain(true);
  });

  it('lets the voice start when the phone never answers', async () => {
    vi.useFakeTimers();
    invoke.mockImplementationOnce(() => new Promise(() => {}));
    const verrou = nouveau();
    let parti = false;
    void verrou.ouvrir().then(() => {
      parti = true;
    });
    await vi.advanceTimersByTimeAsync(700);
    expect(parti).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(parti).toBe(true);
    await vi.advanceTimersByTimeAsync(1000); // The next session waits no longer either.
    vi.useRealTimers();
  });
});

describe('EcranVerrouille on the iPhone', () => {
  let sons: HTMLAudioElement[];
  let blobs: Blob[];
  const rendues: string[] = [];

  beforeEach(() => {
    telephone.systeme = 'ios';
    garder.mockClear();
    sons = [];
    blobs = [];
    rendues.length = 0;
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(rien);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(rien);
    const creer = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((nom: string) => {
      const e = creer(nom);
      if (nom === 'audio') sons.push(e as HTMLAudioElement);
      return e;
    }) as typeof document.createElement);
    URL.createObjectURL = vi.fn((b: Blob) => `blob:silence-${blobs.push(b)}`);
    URL.revokeObjectURL = vi.fn((u: string) => void rendues.push(u));
  });
  afterEach(() => {
    telephone.systeme = 'android';
    vi.restoreAllMocks();
  });

  const nouveau = () =>
    new EcranVerrouille(
      { title: 'Séance 1', artist: 'Lis et Lead', album: 'Le livre', artwork: '/c.jpg' },
      { jouer: rien, pause: rien, reculer: rien, avancer: rien },
    );

  it('holds the sound with a minute of silence, which does not start over all the time', async () => {
    const verrou = nouveau();
    await verrou.ouvrir();
    expect(sons).toHaveLength(1);
    expect(sons[0]!.loop).toBe(true);
    expect(sons[0]!.src).toBe('blob:silence-1');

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

    await verrou.fermer();
    expect(rendues).toEqual(['blob:silence-1']);
    expect(sons[0]!.hasAttribute('src')).toBe(false);
  });

  it('goes back to the short silence when the iPhone refuses the long one', async () => {
    const verrou = nouveau();
    await verrou.ouvrir();
    sons[0]!.dispatchEvent(new Event('error'));
    expect(sons[0]!.src).toBe('data:audio/mpeg;base64,');
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
    await verrou.fermer();
  });

  const demandes = () => garder.mock.calls.map(([demande]) => demande);

  it('tells the iPhone, once each time, that the voice is paused and reads again', async () => {
    const verrou = nouveau();
    await verrou.ouvrir();
    for (const lit of [true, true, false, false, true, true]) verrou.dire(lit, 1, 500, 1);
    await verrou.fermer();
    verrou.dire(false, 1, 500, 1);
    expect(demandes()).toEqual([
      { enabled: true },
      { enabled: true, reading: false },
      { enabled: true, reading: true },
      { enabled: false },
    ]);
  });

  it('tells it the voice was paused before the iPhone was ready', async () => {
    const verrou = nouveau();
    const ouverture = verrou.ouvrir();
    verrou.dire(false, 0, 500, 1);
    await ouverture;
    expect(demandes()).toEqual([{ enabled: true }, { enabled: true, reading: false }]);
    await verrou.fermer();
  });

  it('lets the iPhone sleep ten minutes into a pause, and wakes the sound with the voice', async () => {
    const verrou = nouveau();
    await verrou.ouvrir();
    vi.useFakeTimers();
    verrou.dire(false, 1, 500, 1);
    vi.advanceTimersByTime(9 * 60_000);
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60_000);
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(1);
    verrou.dire(true, 1, 500, 1);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(3_600_000); // An hour of reading: the sound stays.
    expect(HTMLMediaElement.prototype.pause).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    await verrou.fermer();
  });

  it('starts nothing again once the session is closed', async () => {
    const verrou = nouveau();
    await verrou.ouvrir();
    await verrou.fermer();
    sons[0]!.dispatchEvent(new Event('error'));
    expect(sons[0]!.hasAttribute('src')).toBe(false);
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
  });
});
