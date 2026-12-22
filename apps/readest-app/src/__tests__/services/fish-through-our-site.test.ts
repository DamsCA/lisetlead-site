import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The premium voices in the store apps (22 Dec 2026: the Android app built from
// the site's code offered none of them). Neither relay nor key in the build:
// the app asks lisetlead.com, signed in, as the site does.

const natif = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/plugin-http', () => ({ fetch: natif }));
vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));
vi.mock('@/services/tts/TTSUtils', () => ({
  TTSUtils: { getPreferredVoice: () => null, getLangVolume: () => 1 },
}));
vi.mock('@/utils/ssml', () => ({
  parseSSMLMarks: () => ({ marks: [{ name: '0', text: 'Bonjour à tous.', language: 'fr' }] }),
}));

const site = vi.fn();
const reglages = (valeurs: Record<string, string>) => {
  for (const cle of ['NEXT_PUBLIC_FISH_RELAY_URL', 'NEXT_PUBLIC_FISHAUDIO_API_KEY'])
    vi.stubEnv(cle, '');
  for (const [cle, valeur] of Object.entries(valeurs)) vi.stubEnv(cle, valeur);
  vi.stubEnv('API_BASE_URL', undefined);
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://lisetlead.com');
};
const charger = async () => ({
  ...(await import('@/services/tts/FishAudioTTSClient')),
  ...(await import('@/services/features')),
});

describe('premium voices through lisetlead.com', () => {
  beforeEach(() => {
    vi.resetModules();
    natif.mockReset();
    site.mockReset();
    const mp3 = new Uint8Array(2048);
    mp3.set([0x49, 0x44, 0x33]);
    site.mockImplementation(
      async () => new Response(mp3, { status: 200, headers: { 'Content-Type': 'audio/mpeg' } }),
    );
    vi.stubGlobal('fetch', site);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('offers them in the store app, and reads with them first', async () => {
    reglages({ NEXT_PUBLIC_APP_PLATFORM: 'tauri', NEXT_PUBLIC_CLOUD_ENABLED: 'true' });
    const { FishAudioTTSClient, FISH_VOICE_BY_DEFAULT } = await charger();
    const client = new FishAudioTTSClient();
    expect(await client.init()).toBe(true);
    expect((await client.getAllVoices()).every((v) => !v.disabled)).toBe(true);
    expect(FISH_VOICE_BY_DEFAULT).toBe(true);
  });

  it('asks lisetlead.com, signed in, never Fish with an empty key', async () => {
    reglages({ NEXT_PUBLIC_APP_PLATFORM: 'tauri', NEXT_PUBLIC_CLOUD_ENABLED: 'true' });
    const { FishAudioTTSClient } = await charger();
    const client = new FishAudioTTSClient();
    await client.init();
    for await (const _ of client.speak('<speak/>', new AbortController().signal, true)) void _;
    await vi.waitFor(() => expect(site).toHaveBeenCalled());
    const [url, options] = site.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://lisetlead.com/api/fishaudio/tts?timestamps=1');
    expect(new Headers(options.headers).get('Authorization')).toBe('Bearer jeton');
    expect(natif).not.toHaveBeenCalled();
  });

  it('leaves an app without our accounts as it was', async () => {
    reglages({ NEXT_PUBLIC_APP_PLATFORM: 'tauri', NEXT_PUBLIC_CLOUD_ENABLED: '' });
    const { FishAudioTTSClient, FISH_VOICE_BY_DEFAULT } = await charger();
    expect(await new FishAudioTTSClient().init()).toBe(false);
    expect(FISH_VOICE_BY_DEFAULT).toBe(false);
  });

  it('leaves an app with its own relay on that relay', async () => {
    reglages({
      NEXT_PUBLIC_APP_PLATFORM: 'tauri',
      NEXT_PUBLIC_CLOUD_ENABLED: 'true',
      NEXT_PUBLIC_FISH_RELAY_URL: 'https://relay.test',
    });
    const { FISH_THROUGH_OUR_SITE, FISH_VOICE_BY_DEFAULT } = await charger();
    expect(FISH_THROUGH_OUR_SITE).toBe(false);
    expect(FISH_VOICE_BY_DEFAULT).toBe(false);
  });
});
