import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { TTSVoicesGroup } from '@/services/tts/types';
import type { PlayerTab } from '@/app/reader/components/tts/TTSBar';

const viewSettings: Record<string, unknown> = {
  ttsRate: 1,
  translationEnabled: true,
  translateTargetLang: 'fr',
};
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string, o?: Record<string, unknown>) =>
    s.replace(/\{\{(\w+)\}\}/g, (_m, k) => String(o?.[k] ?? '')),
}));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {} }) }));
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({ getViewSettings: () => viewSettings, setViewSettings: vi.fn() }),
}));
vi.mock('@/store/bookDataStore', () => ({
  useBookDataStore: () => ({ getBookData: () => ({ book: { primaryLanguage: 'en' } }) }),
}));
const saveViewSettings = vi.fn();
vi.mock('@/helpers/settings', () => ({
  saveViewSettings: (...args: unknown[]) => saveViewSettings(...args),
}));
vi.mock('@/utils/misc', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/misc')>()),
  getLocale: () => 'en',
}));

import TTSPanel from '@/app/reader/components/tts/TTSPanel';

const memoryStorage = (): Storage => {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
};

const FISH: TTSVoicesGroup = {
  id: 'fish-audio',
  name: 'Fish Audio',
  voices: [
    { id: 'sarah', name: 'Sarah (Fish Audio)', lang: 'en-US' },
    { id: 'selene', name: 'Selene (Fish Audio)', lang: 'en-US' },
    { id: 'claire', name: 'Claire (Fish Audio)', lang: 'fr-FR' },
  ],
};

const props = (tab: PlayerTab = 'speed') => ({
  bookKey: 'book1-view1',
  ttsLang: 'en',
  isPlaying: true,
  tab,
  onTab: vi.fn(),
  chapterTitle: 'Down the Rabbit-Hole',
  line: { position: 0.25, minutes: 16, wholeBook: false },
  bookRemainingSec: 5 * 3600 + 20 * 60,
  sleepChoice: 0,
  sleepMinutes: 40,
  sleepState: { deadline: 0, leftMs: 0 },
  onTogglePlay: vi.fn(),
  onBackward: vi.fn(),
  onForward: vi.fn(),
  onSeekInChapter: vi.fn(),
  onSkipChapter: vi.fn(),
  onSetRate: vi.fn(),
  onSetSleepTimer: vi.fn(),
  onAddSleepTime: vi.fn(),
  onSetLangVolume: vi.fn(),
  onGetVoices: vi.fn(async () => [FISH]),
  onSetVoice: vi.fn(),
  onGetVoiceIdForLang: vi.fn(async (lang: string) => (lang === 'fr' ? 'claire' : 'sarah')),
  onToggleTTSBar: vi.fn(),
});

const renderPanel = async (p = props()) => {
  const view = render(<TTSPanel {...p} />);
  // Voices are fetched after the first render.
  await act(async () => {});
  return { ...p, ...view };
};

/** The wheel, rolled by a finger to a notch: 12 px each. */
const roll = async (name: string, notch: number) => {
  const wheel = screen.getByRole('slider', { name });
  Object.defineProperty(wheel, 'scrollLeft', { value: notch * 12, configurable: true });
  fireEvent.scroll(wheel);
  await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
};

describe('TTSPanel', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', memoryStorage());
    viewSettings['ttsRate'] = 1;
    saveViewSettings.mockClear();
  });
  afterEach(() => cleanup());

  // Reported 15 Oct 2026: 1.0 too slow, 1.1 too fast, nothing in between; and
  // 16 Oct: a sensitive wheel rather than pressing plus or minus.
  it('rolls the speed wheel to the hundredth', async () => {
    const p = await renderPanel();
    await roll('Speed', 52); // from 0.5
    expect(p.onSetRate).toHaveBeenLastCalledWith(1.02);
    expect(screen.getAllByText('1.02×').length).toBeGreaterThan(0);
  });

  it('steps the wheel by a hundredth from the keyboard', async () => {
    const p = await renderPanel();
    const wheel = screen.getByRole('slider', { name: 'Speed' });
    fireEvent.keyDown(wheel, { key: 'ArrowRight' });
    expect(p.onSetRate).toHaveBeenLastCalledWith(1.01);
    fireEvent.keyDown(wheel, { key: 'PageUp' });
    expect(p.onSetRate).toHaveBeenLastCalledWith(1.05);
  });

  // « Une fois que j'ai utilisé, ça ne reste pas » (28 Dec 2026): closed within
  // the 400 ms, the panel used to lose the speed just chosen.
  it('keeps the speed for every book, even when the panel closes at once', async () => {
    const p = await renderPanel();
    fireEvent.click(screen.getByRole('button', { name: '1.2×' }));
    expect(p.onSetRate).toHaveBeenLastCalledWith(1.2);
    expect(saveViewSettings).not.toHaveBeenCalled();
    p.unmount();
    expect(saveViewSettings).toHaveBeenCalledWith({}, 'book1-view1', 'ttsRate', 1.2, false, false);
  });

  // Reported 15 Oct 2026: the French voice much louder, and no way to change it.
  it('sets each language’s volume on its own', async () => {
    const p = await renderPanel(props('voice'));
    fireEvent.change(screen.getByLabelText('Volume of Français'), { target: { value: '60' } });
    expect(p.onSetLangVolume).toHaveBeenLastCalledWith('fr', 0.6);
    expect(screen.getByText('60 %')).toBeTruthy();
  });

  it('shows the voice of each language and lets another be chosen', async () => {
    const p = await renderPanel(props('voice'));
    expect(screen.getByRole('tab', { name: /Voice/ }).textContent).toBe('VoiceSarah');
    expect(screen.getByText('Sarah (Fish Audio)')).toBeTruthy();
    expect(screen.getByText('Claire (Fish Audio)')).toBeTruthy();

    fireEvent.click(screen.getByText('English'));
    const list = within(screen.getByRole('radiogroup', { name: 'English' }));
    expect(list.getAllByRole('radio').map((c) => c.textContent)).toEqual([
      'Sarah (Fish Audio)',
      'Selene (Fish Audio)',
    ]);
    fireEvent.click(list.getByRole('radio', { name: 'Selene (Fish Audio)' }));
    expect(p.onSetVoice).toHaveBeenCalledWith('selene', 'en-US');
  });

  it('says where the voice is in the chapter, and how long is left', async () => {
    await renderPanel();
    expect(screen.getByText('Down the Rabbit-Hole')).toBeTruthy();
    expect(screen.getByText('4 min')).toBeTruthy();
    expect(screen.getByText('− 12 min')).toBeTruthy();
    expect(screen.getByText('Book ends in 5 h 20')).toBeTruthy();
  });

  it('goes anywhere in the chapter once the thumb is let go, and to the next one', async () => {
    const p = await renderPanel();
    const line = screen.getByRole('slider', { name: 'Place in the chapter' }) as HTMLInputElement;
    fireEvent.input(line, { target: { value: '500' } });
    expect(screen.getByText('8 min')).toBeTruthy();
    expect(p.onSeekInChapter).not.toHaveBeenCalled();
    line.dispatchEvent(new Event('change'));
    expect(p.onSeekInChapter).toHaveBeenCalledWith(0.5);
    fireEvent.click(screen.getByRole('button', { name: 'Next Chapter' }));
    expect(p.onSkipChapter).toHaveBeenCalledWith(1);
  });

  // « On peut même pas choisir le temps qu'on veut » (28 Dec 2026).
  it('sets the sleep timer to any number of minutes', async () => {
    const p = await renderPanel(props('timer'));
    await roll('Sleep timer', 36); // from 1 minute
    expect(screen.getByText('Stops in 37 min')).toBeTruthy();
    expect(p.onSetSleepTimer).not.toHaveBeenCalled();
    p.unmount();
    expect(p.onSetSleepTimer).toHaveBeenCalledWith(37);
  });

  it('sets it by a tap, to the end of the chapter, or to none', async () => {
    const p = await renderPanel(props('timer'));
    fireEvent.click(screen.getByRole('button', { name: '30 min' }));
    expect(p.onSetSleepTimer).toHaveBeenLastCalledWith(30);
    fireEvent.click(screen.getByRole('button', { name: 'End of the chapter' }));
    expect(p.onSetSleepTimer).toHaveBeenLastCalledWith(-1);
    fireEvent.click(screen.getByRole('button', { name: 'No timer' }));
    expect(p.onSetSleepTimer).toHaveBeenLastCalledWith(0);
  });

  it('counts down, and gives five more minutes', async () => {
    const p = await renderPanel({
      ...props('timer'),
      sleepChoice: 25,
      sleepState: { deadline: 0, leftMs: 24 * 60_000 },
    });
    expect(screen.getByText('Stops in 24:00')).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Sleep timer/ }).textContent).toBe('Sleep timer24 min');
    fireEvent.click(screen.getByRole('button', { name: '+ 5 min' }));
    expect(p.onAddSleepTime).toHaveBeenCalledWith(5);
  });
});
