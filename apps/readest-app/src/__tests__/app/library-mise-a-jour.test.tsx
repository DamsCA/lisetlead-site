import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const ouvrir = vi.fn();
const installee = vi.fn();
vi.mock('@tauri-apps/api/app', () => ({ getVersion: () => installee() }));
vi.mock('@/utils/open', () => ({ openExternalUrl: (url: string) => ouvrir(url) }));
vi.mock('@/utils/mesure', () => ({ mesurer: vi.fn() }));
vi.mock('@/utils/notifications', () => ({
  APP_STORE: 'https://apps.apple.com/app/lis-et-lead/id6839031055',
}));
vi.mock('@/services/environment', () => ({
  ourApiUrl: (chemin: string) => `https://lisetlead.com${chemin}`,
}));
vi.mock('@/app/library/utils/tutoriel', () => ({
  pseudoEnAttente: () => false,
  tutorielOuvert: () => false,
}));

import MiseAJour from '@/app/library/components/MiseAJour';
import { PAUSE_BOUTIQUE_MS, PAUSE_PLUS_TARD_MS, aAnnoncer } from '@/app/library/utils/miseAJour';
import { lireVersionApple, lireVersionGoogle, versionsAppli } from '@/libs/ouiread/versionsAppli';

const TITRE = 'Une nouvelle version de Lis et Lead est disponible';
const MAINTENANT = Date.parse('2026-12-22T04:00:00Z');

describe('when an update is announced', () => {
  it('only when the store has a newer version than the app', () => {
    expect(aAnnoncer('1.1.7', '1.1.8', {}, MAINTENANT)).toBe(true);
    expect(aAnnoncer('1.1.9', '1.1.10', {}, MAINTENANT)).toBe(true);
    expect(aAnnoncer('1.1.8', '1.1.8', {}, MAINTENANT)).toBe(false);
    // An app of the test track, ahead of the store.
    expect(aAnnoncer('1.1.9', '1.1.8', {}, MAINTENANT)).toBe(false);
    expect(aAnnoncer('1.1.7', null, {}, MAINTENANT)).toBe(false);
  });

  it('waits after « Plus tard », unless a newer version still comes out', () => {
    const etat = { version: '1.1.8', jusqua: MAINTENANT + PAUSE_PLUS_TARD_MS };
    expect(aAnnoncer('1.1.7', '1.1.8', etat, MAINTENANT + 1000)).toBe(false);
    expect(aAnnoncer('1.1.7', '1.1.8', etat, MAINTENANT + PAUSE_PLUS_TARD_MS)).toBe(true);
    expect(aAnnoncer('1.1.7', '1.1.9', etat, MAINTENANT + 1000)).toBe(true);
  });
});

describe('the version each store offers', () => {
  it('is read from their public pages', () => {
    expect(lireVersionApple('{"resultCount":1,"results":[{"version":"1.1.5"}]}')).toBe('1.1.5');
    expect(lireVersionGoogle('x,[[["1.1.5"]],[[[36]],[[[24,"7.0"]]]],y')).toBe('1.1.5');
  });

  it('is unknown rather than wrong when a page changes', () => {
    expect(lireVersionApple('{"resultCount":0,"results":[]}')).toBeNull();
    expect(lireVersionApple('<html>')).toBeNull();
    expect(lireVersionGoogle('<html>consent</html>')).toBeNull();
    expect(lireVersionGoogle('[[["VARY"]],')).toBeNull();
  });

  it('is not the one Apple keeps for a day under the same address', async () => {
    let enVente = '1.1.5';
    const parAdresse = new Map<string, string>();
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const corps = url.includes('itunes')
          ? `{"results":[{"version":"${enVente}"}]}`
          : `[[["${enVente}"]]]`;
        if (!parAdresse.has(url) || !url.includes('itunes')) parAdresse.set(url, corps);
        return { ok: true, text: async () => parAdresse.get(url) };
      }),
    );
    expect(await versionsAppli(MAINTENANT)).toEqual({ android: '1.1.5', ios: '1.1.5' });
    enVente = '1.1.8';
    // Asked again too soon: our own 15 minutes of memory.
    expect((await versionsAppli(MAINTENANT + 60_000)).ios).toBe('1.1.5');
    expect((await versionsAppli(MAINTENANT + 15 * 60_000)).ios).toBe('1.1.8');
    vi.unstubAllGlobals();
  });
});

describe('the « Mise à jour » card', () => {
  const enBoutique = vi.fn();
  let garde: Record<string, string>;

  beforeEach(() => {
    vi.useFakeTimers();
    garde = {};
    vi.stubGlobal('localStorage', {
      getItem: (c: string) => garde[c] ?? null,
      setItem: (c: string, v: string) => {
        garde[c] = v;
      },
    });
    installee.mockResolvedValue('1.1.7');
    enBoutique.mockResolvedValue({ android: '1.1.8', ios: '1.1.7' });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: enBoutique })),
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  const ouvrirAppli = async (canal: string) => {
    vi.stubEnv('NEXT_PUBLIC_DIST_CHANNEL', canal);
    render(<MiseAJour />);
    await act(() => vi.advanceTimersByTimeAsync(2000));
  };

  it('opens Google Play from the Android app, then keeps quiet for a day', async () => {
    await ouvrirAppli('playstore');
    expect(fetch).toHaveBeenCalledWith('https://lisetlead.com/api/appli/version');
    expect(screen.getByText(TITRE)).toBeTruthy();
    fireEvent.click(screen.getByText('Mettre à jour'));
    expect(ouvrir).toHaveBeenCalledWith(
      'https://play.google.com/store/apps/details?id=com.lisetlead.app',
    );
    expect(screen.queryByText(TITRE)).toBeNull();
    const etat = JSON.parse(garde['lel-mise-a-jour']!);
    expect(etat).toEqual({ version: '1.1.8', jusqua: expect.any(Number) });
    expect(etat.jusqua - Date.now()).toBeLessThanOrEqual(PAUSE_BOUTIQUE_MS);
  });

  it('follows the App Store, not Google Play, on the iPhone', async () => {
    await ouvrirAppli('appstore');
    expect(screen.queryByText(TITRE)).toBeNull();
    enBoutique.mockResolvedValue({ android: '1.1.8', ios: '1.1.8' });
    // The app left in the background, opened again once the update is out.
    document.dispatchEvent(new Event('visibilitychange'));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    fireEvent.click(screen.getByText('Mettre à jour'));
    expect(ouvrir).toHaveBeenCalledWith('https://apps.apple.com/app/lis-et-lead/id6839031055');
  });

  it('stays away after « Plus tard »', async () => {
    await ouvrirAppli('playstore');
    fireEvent.click(screen.getByText('Plus tard'));
    document.dispatchEvent(new Event('visibilitychange'));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(screen.queryByText(TITRE)).toBeNull();
    expect(ouvrir).not.toHaveBeenCalled();
  });

  it('never asks nor shows anything on the site', async () => {
    await ouvrirAppli('');
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByText(TITRE)).toBeNull();
  });

  it('says nothing offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await ouvrirAppli('playstore');
    expect(screen.queryByText(TITRE)).toBeNull();
  });
});
