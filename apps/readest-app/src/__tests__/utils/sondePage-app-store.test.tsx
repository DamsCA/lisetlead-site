import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import LiensPage from '@/app/liens/page';
import { SONDE_PAGE } from '@/utils/sondePage';

// The App Store button of app/liens (owner's go, 4 Dec 2026). TikTok's browser on
// an iPhone does not open App Store links: the page then shows how to find the app
// in the App Store. On Android it points to the Google Play button, which works the
// same way since the app went live on Google Play (20 Dec 2026).

const IPHONE_TIKTOK =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.0.0 BytedanceWebview/d8a21c6';
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID_TIKTOK =
  'Mozilla/5.0 (Linux; Android 14; SM-A145F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.107 Mobile Safari/537.36 trill_370004 BytedanceWebview/d8a21c6';

const PAGE = `
  <a href="https://apps.apple.com/app/lis-et-lead/id6839031055" data-lel="liens_app_store" data-lel-app-store="1">
    <svg id="pomme"><path></path></svg><span>Télécharger dans l’App Store</span>
  </a>
  <p id="lel-aide-ios" hidden>iPhone</p>
  <p id="lel-aide-android" hidden>Android</p>
  <a href="https://play.google.com/store/apps/details?id=com.lisetlead.app" data-lel="liens_play" data-lel-play="1">
    <svg id="play"><path></path></svg><span>Télécharger sur Google Play</span>
  </a>
  <p id="lel-aide-play" hidden>Google Play</p>
  <p id="lel-aide-play-ios" hidden>iPhone</p>`;
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

// The page in a document and a window of its own, so that each test starts afresh
// (the script adds its listeners to both).
const ouvrir = (userAgent: string) => {
  const page = window.document.implementation.createHTMLDocument('liens');
  page.body.innerHTML = PAGE;
  let visibilite: DocumentVisibilityState = 'visible';
  Object.defineProperty(page, 'visibilityState', { get: () => visibilite, configurable: true });
  // __lelVue: the page is drawn (components/MesureAudience), as when readers tap.
  const fenetre = Object.assign(new EventTarget(), {
    location: { pathname: '/liens', search: '' },
    __lelVue: true,
  });
  const sendBeacon = vi.fn((_adresse: string, _corps: string) => true);
  const stockage = { getItem: () => null };
  new Function('window', 'document', 'navigator', 'localStorage', SONDE_PAGE)(
    fenetre,
    page,
    { userAgent, sendBeacon },
    stockage,
  );
  return {
    envoyes: () => sendBeacon.mock.calls.map((appel) => JSON.parse(appel[1]).e),
    // A tap on the apple (or the Google Play logo), inside the button.
    toucher: (bouton: 'pomme' | 'play' = 'pomme') => {
      const clic = new MouseEvent('click', { bubbles: true, cancelable: true });
      page.querySelector(`#${bouton} path`)!.dispatchEvent(clic);
      return clic;
    },
    // The App Store came to the front.
    cacher: () => {
      visibilite = 'hidden';
      page.dispatchEvent(new Event('visibilitychange'));
    },
    cachee: (id: string) => page.getElementById(id)!.hidden,
  };
};

describe('the App Store button of /liens', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('in TikTok on an iPhone, shows how to find the app when the App Store did not open', () => {
    const page = ouvrir(IPHONE_TIKTOK);
    const clic = page.toucher();
    // The App Store is still tried, as before.
    expect(clic.defaultPrevented).toBe(false);
    expect(page.cachee('lel-aide-ios')).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(page.cachee('lel-aide-ios')).toBe(false);
    expect(page.cachee('lel-aide-android')).toBe(true);
    expect(page.envoyes()).toEqual(['liens_app_store', 'liens_app_store_bloque']);
  });

  it('counts every tap but says « bloqué » once', () => {
    const page = ouvrir(IPHONE_TIKTOK);
    page.toucher();
    vi.advanceTimersByTime(500);
    page.toucher();
    vi.advanceTimersByTime(1500);
    page.toucher();
    vi.advanceTimersByTime(1500);
    expect(page.envoyes()).toEqual([
      'liens_app_store',
      'liens_app_store',
      'liens_app_store_bloque',
      'liens_app_store',
    ]);
  });

  it('on an iPhone where the App Store opens, notes it and shows nothing', () => {
    const page = ouvrir(IPHONE_SAFARI);
    page.toucher();
    page.cacher();
    vi.advanceTimersByTime(1500);
    expect(page.cachee('lel-aide-ios')).toBe(true);
    expect(page.envoyes()).toEqual(['liens_app_store', 'liens_app_store_parti']);
  });

  it('on Android, stays on the page and points to the Google Play button', () => {
    const page = ouvrir(ANDROID_TIKTOK);
    const clic = page.toucher();
    expect(clic.defaultPrevented).toBe(true);
    expect(page.cachee('lel-aide-android')).toBe(false);
    expect(page.cachee('lel-aide-ios')).toBe(true);
    expect(page.envoyes()).toEqual(['liens_app_store', 'liens_app_store_android']);
  });

  it('the page holds both helps, hidden, and never sends the reader to the browser', () => {
    const html = renderToStaticMarkup(<LiensPage />);
    expect(html).toMatch(/<a [^>]*data-lel-app-store="1"/);
    expect(html).toMatch(/<p id="lel-aide-ios" hidden=""/);
    expect(html).toMatch(/<p id="lel-aide-android" hidden=""/);
    expect(html).toContain('cherchez « Lis et Lead »');
    expect(html).not.toMatch(/navigateur|⋯/);
  });
});

describe('the Google Play button of /liens', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('on Android, opens Google Play and notes it when the page goes away', () => {
    const page = ouvrir(ANDROID_CHROME);
    const clic = page.toucher('play');
    expect(clic.defaultPrevented).toBe(false);
    page.cacher();
    vi.advanceTimersByTime(1500);
    expect(page.cachee('lel-aide-play')).toBe(true);
    expect(page.envoyes()).toEqual(['liens_play', 'liens_play_parti']);
  });

  it('in TikTok on Android, shows how to find the app when Google Play did not open', () => {
    const page = ouvrir(ANDROID_TIKTOK);
    page.toucher('play');
    expect(page.cachee('lel-aide-play')).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(page.cachee('lel-aide-play')).toBe(false);
    expect(page.cachee('lel-aide-play-ios')).toBe(true);
    expect(page.envoyes()).toEqual(['liens_play', 'liens_play_bloque']);
  });

  it('on an iPhone, stays on the page and points to the App Store button', () => {
    const page = ouvrir(IPHONE_TIKTOK);
    const clic = page.toucher('play');
    expect(clic.defaultPrevented).toBe(true);
    expect(page.cachee('lel-aide-play-ios')).toBe(false);
    expect(page.cachee('lel-aide-play')).toBe(true);
    expect(page.envoyes()).toEqual(['liens_play', 'liens_play_ios']);
  });

  it('the App Store and Google Play helps are counted apart', () => {
    const page = ouvrir(ANDROID_TIKTOK);
    page.toucher('pomme');
    page.toucher('play');
    vi.advanceTimersByTime(1500);
    expect(page.envoyes()).toEqual([
      'liens_app_store',
      'liens_app_store_android',
      'liens_play',
      'liens_play_bloque',
    ]);
  });

  it('the page has a live Google Play link and both of its helps, hidden', () => {
    const html = renderToStaticMarkup(<LiensPage />);
    expect(html).toMatch(
      /<a href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.lisetlead\.app" data-lel="liens_play" data-lel-play="1"/,
    );
    expect(html).toMatch(/<p id="lel-aide-play" hidden=""/);
    expect(html).toMatch(/<p id="lel-aide-play-ios" hidden=""/);
    expect(html).not.toMatch(/[Bb]ientôt/);
  });
});
