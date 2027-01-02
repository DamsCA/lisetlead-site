import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A tap on a reminder, and the end of a free trial that the phone may not have said
// (components/RappelLecture.tsx).

const push = vi.fn();
const replace = vi.fn();
let page = '/library';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace }),
  usePathname: () => page,
}));
vi.mock('@/libs/ouiread/mois/possible', () => ({ APERCU: false, MOIS_POSSIBLE: true }));
vi.mock('@/services/environment', () => ({ isTauriAppPlatform: () => true }));
vi.mock('@/utils/mesure', () => ({ mesurer: () => {} }));
let touche = false;
let etat = 'actives';
vi.mock('@/utils/rappelAppli', () => ({
  etatRappel: async () => etat,
  rafraichirRappel: async () => {
    const t = touche;
    touche = false;
    return t;
  },
  replanifierRappel: async () => {},
}));
let lien: string | null = null;
vi.mock('@/utils/pushAppli', () => ({
  lienDuPush: async () => {
    const l = lien;
    lien = null;
    return l;
  },
  suivrePush: async () => {},
}));
vi.mock('@/utils/moisAppli', () => ({ relireEssai: async () => false }));
let fin: { jour: string; suite: string } | null = null;
const finADire = vi.fn((_leTelephone: boolean) => fin);
const noterFinDite = vi.fn();
let destination = '/mois';
vi.mock('@/utils/moisRappel', () => ({
  pageDuRappel: () => destination,
  finADire: (t: boolean) => finADire(t),
  noterFinDite: () => noterFinDite(),
}));

import RappelLecture from '@/components/RappelLecture';
import { ACHAT_RECU } from '@/libs/payment/iap/boutiqueAppli';
import { RAPPEL_DU_MOIS, RAPPEL_TOUCHE } from '@/utils/rappelNatif';

const passer = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  page = '/library';
  touche = false;
  etat = 'actives';
  fin = null;
  destination = '/mois';
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a tap on a reminder', () => {
  const versLeMois = vi.fn();
  beforeEach(() => window.addEventListener(RAPPEL_DU_MOIS, versLeMois));
  afterEach(() => window.removeEventListener(RAPPEL_DU_MOIS, versLeMois));

  it('with the app closed or behind: seen as it comes to the front', async () => {
    touche = true;
    render(<RappelLecture />);
    await passer(0);
    expect(push.mock.calls).toEqual([['/mois']]);
  });

  it('with the app on screen: the phone says so, and the month shows it afresh', async () => {
    render(<RappelLecture />);
    await passer(2000);
    expect(push).not.toHaveBeenCalled();
    touche = true;
    act(() => void window.dispatchEvent(new Event(RAPPEL_TOUCHE)));
    await passer(0);
    expect(push.mock.calls).toEqual([['/mois']]);
    expect(versLeMois).toHaveBeenCalledTimes(1);
  });

  it('the challenge’s leads to the challenge', async () => {
    destination = '/defi';
    touche = true;
    render(<RappelLecture />);
    await passer(0);
    expect(push.mock.calls).toEqual([['/defi']]);
    expect(versLeMois).not.toHaveBeenCalled();
  });
});

describe('a tap on a notification we sent', () => {
  it('leads to its page, once', async () => {
    lien = '/defi';
    render(<RappelLecture />);
    await passer(2000);
    expect(push.mock.calls).toEqual([['/defi']]);
  });

  it('the month had opened over it: to its page all the same, then no more', async () => {
    lien = '/defi';
    const { rerender } = render(<RappelLecture />);
    await passer(0);
    page = '/mois';
    rerender(<RappelLecture />);
    expect(replace.mock.calls).toEqual([['/defi']]);
    page = '/defi';
    rerender(<RappelLecture />);
    // From there, the month is the reader's own choice.
    page = '/mois';
    rerender(<RappelLecture />);
    expect(replace).toHaveBeenCalledTimes(1);
  });
});

describe('the end of a free trial, said by the app', () => {
  const suite =
    'Si vous ne l’avez pas arrêté, votre abonnement commence ce jour-là : 59,99 € par an.';
  const titre = () =>
    screen.queryByRole('heading', { name: 'Votre essai se termine le 30 décembre.' });
  beforeEach(() => {
    fin = { jour: '30 décembre', suite };
  });

  it('with what comes after, and leads to where it is stopped', async () => {
    render(<RappelLecture />);
    await passer(2000);
    expect(titre()).toBeTruthy();
    expect(screen.getByText(suite)).toBeTruthy();
    expect(finADire).toHaveBeenCalledWith(true);
    expect(noterFinDite).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continuer ou arrêter' }));
    await passer(0);
    expect(push.mock.calls).toEqual([['/mois']]);
    expect(noterFinDite).toHaveBeenCalledTimes(1);
    expect(titre()).toBeNull();
  });

  it('knows when the phone will not say it', async () => {
    etat = 'bloquees';
    render(<RappelLecture />);
    await passer(2000);
    expect(finADire).toHaveBeenLastCalledWith(false);
    expect(titre()).toBeTruthy();
  });

  it('closed, it is not said again', async () => {
    render(<RappelLecture />);
    await passer(2000);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    await passer(0);
    expect(noterFinDite).toHaveBeenCalledTimes(1);
    expect(titre()).toBeNull();
  });

  it('never over the month’s page, which shows it by itself', async () => {
    page = '/mois';
    render(<RappelLecture />);
    await passer(2000);
    expect(titre()).toBeNull();
  });
});

describe('what the phones say to the page', () => {
  const natif = (chemin: string) =>
    readFileSync(join('src-tauri/plugins/tauri-plugin-native-bridge', chemin), 'utf8');

  it('has the same names on both sides', () => {
    const android = natif('android/src/main/java/NativeBridgePlugin.kt');
    const achats = natif('android/src/googleplay/java/com/readest/native_bridge/BillingManager.kt');
    const iphone = natif('ios/Sources/NativeBridgePlugin.swift');
    expect(android).toContain(`tellPage("${RAPPEL_TOUCHE}")`);
    expect(achats).toContain(`tellPage("${ACHAT_RECU}")`);
    expect(iphone).toContain(`tellPage("${RAPPEL_TOUCHE}")`);
    expect(iphone).toContain(`tellPage("${ACHAT_RECU}")`);
  });
});
