import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

// The challenge's counter in the store apps (22 Dec 2026: twenty minutes heard
// in the Android app earned nothing and broke a reader's run of days). The app
// has no server behind it: its minutes must be sent to lisetlead.com.

vi.mock('@/utils/access', () => ({ getAccessToken: async () => 'jeton' }));

import DefiLecture from '@/app/reader/components/DefiLecture';
import { eventDispatcher } from '@/utils/event';

const appels = vi.fn();

const ecouterUneMinute = async () => {
  render(<DefiLecture />);
  await act(async () => {
    await eventDispatcher.dispatch('tts-playback-state', {
      bookKey: '5ac30044b831-abc',
      state: 'playing',
    });
    await vi.advanceTimersByTimeAsync(60_000);
  });
};

describe('DefiLecture', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    appels.mockReset();
    appels.mockImplementation(async () => Response.json({ minutes: 1, compte: true }));
    vi.stubGlobal('fetch', appels);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('sends the minutes of the phone app to lisetlead.com', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_PLATFORM', 'tauri');
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://lisetlead.com');
    vi.stubEnv('API_BASE_URL', undefined);
    await ecouterUneMinute();
    expect(appels).toHaveBeenCalledTimes(1);
    const [url, options] = appels.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://lisetlead.com/api/defi/minute');
    expect(JSON.parse(String(options.body))).toEqual({ livre: '5ac30044b831', mode: 'ecoute' });
  });

  it('keeps the relative address on the site', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_PLATFORM', 'web');
    await ecouterUneMinute();
    expect(appels.mock.calls[0]?.[0]).toBe('/api/defi/minute');
  });
});
