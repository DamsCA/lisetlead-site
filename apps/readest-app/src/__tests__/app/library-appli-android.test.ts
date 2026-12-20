import { describe, expect, it } from 'vitest';
import { aProposer, surAndroid } from '@/app/library/utils/appliAndroid';

const SEMAINE = 7 * 86_400_000;
const MAINTENANT = Date.parse('2026-12-20T17:30:00Z');

describe('the Google Play card of the library', () => {
  it('is for Android phones only, TikTok browser included', () => {
    expect(
      surAndroid(
        'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
      ),
    ).toBe(true);
    expect(
      surAndroid(
        'Mozilla/5.0 (Linux; Android 13; SM-A536B Build/TP1A; wv) AppleWebKit/537.36 Version/4.0 Chrome/120.0 Mobile Safari/537.36 musical_ly_2023405030 BytedanceWebview/d8a21c6',
      ),
    ).toBe(true);
    expect(
      surAndroid(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
      ),
    ).toBe(false);
    expect(
      surAndroid(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      ),
    ).toBe(false);
  });

  it('is offered until the reader installs, puts it off twice, or within a week of « Plus tard »', () => {
    expect(aProposer({}, MAINTENANT)).toBe(true);
    expect(aProposer({ fini: true }, MAINTENANT)).toBe(false);
    expect(aProposer({ n: 1, le: MAINTENANT - 3 * 86_400_000 }, MAINTENANT)).toBe(false);
    expect(aProposer({ n: 1, le: MAINTENANT - SEMAINE }, MAINTENANT)).toBe(true);
    expect(aProposer({ n: 2, le: MAINTENANT - 30 * 86_400_000 }, MAINTENANT)).toBe(false);
  });
});
