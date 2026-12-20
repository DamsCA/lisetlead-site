'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { isWebAppPlatform } from '@/services/environment';
import { mesurer } from '@/utils/mesure';
import { pseudoEnAttente, tutorielOuvert } from '../utils/tutoriel';
import {
  CLE_APPLI_ANDROID,
  type EtatAppliAndroid,
  GOOGLE_PLAY,
  aProposer,
  surAndroid,
} from '../utils/appliAndroid';

// The Android app is on Google Play (live 20 Dec 2026, console « Date de sortie :
// 20 déc. 14:18 »). Owner's ask the same day: « mettre une notification pour les
// personnes qui utilisent l'application sur leur navigateur, leur dire que ça y
// est, c'est enfin disponible sur Play Store ». The site's push notifications
// reach almost nobody in a browser (one device, the owner's own computer, on 20
// Dec), so the news is told here: a card at the bottom of the library, for a
// signed-in reader on an Android phone. Waits until no window or other bottom
// card is showing. « Installer l'appli » ends it; « Plus tard » hides it for a
// week, and twice for good (utils/appliAndroid.ts).

const lire = (): EtatAppliAndroid => {
  try {
    const e = JSON.parse(localStorage.getItem(CLE_APPLI_ANDROID) || '{}') as EtatAppliAndroid;
    return e && typeof e === 'object' ? e : {};
  } catch {
    return {};
  }
};

const ecrire = (e: EtatAppliAndroid) => {
  try {
    localStorage.setItem(CLE_APPLI_ANDROID, JSON.stringify(e));
  } catch {
    // Private mode: offered again next time.
  }
};

const occupe = () =>
  tutorielOuvert() ||
  pseudoEnAttente() ||
  !!document.querySelector('[aria-modal="true"], [data-lel-carte-bas]:not([data-lel-android])');

export default function AppliAndroid() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!user || !isWebAppPlatform() || !surAndroid(navigator.userAgent)) return;
    if (!aProposer(lire(), Date.now())) return;
    let fini = false;
    let essais = 0;
    let minuterie = 0;
    const attendre = () => {
      if (fini) return;
      if (occupe()) {
        if (++essais < 60) minuterie = window.setTimeout(attendre, 2000);
        return;
      }
      setVisible(true);
      mesurer('appli_android_vue');
    };
    minuterie = window.setTimeout(attendre, 4000);
    return () => {
      fini = true;
      window.clearTimeout(minuterie);
    };
  }, [user]);

  if (!visible) return null;

  const installer = () => {
    ecrire({ ...lire(), fini: true });
    mesurer('appli_android_installer');
    setVisible(false);
  };

  const plusTard = () => {
    const e = lire();
    ecrire({ ...e, n: (e.n ?? 0) + 1, le: Date.now() });
    mesurer('appli_android_plus_tard');
    setVisible(false);
  };

  return (
    <div
      data-lel-carte-bas
      data-lel-android
      className='fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl p-4 shadow-xl'
      style={{ background: '#101728', color: '#f3ecdd', border: '1px solid rgba(232,192,106,.45)' }}
      role='status'
    >
      <p className='text-xs font-bold uppercase tracking-widest' style={{ color: '#e8c06a' }}>
        Nouveau
      </p>
      <p className='mt-1 text-base font-semibold' style={{ color: '#f3d48d' }}>
        Lis et Lead est sur Google Play
      </p>
      <p className='mt-1 text-sm opacity-85'>
        L’appli Android est enfin là. Connectez-vous avec le même compte&nbsp;: vos livres et vos
        points du défi vous y attendent.
      </p>
      <div className='mt-3 flex gap-2'>
        <a
          href={GOOGLE_PLAY}
          target='_blank'
          rel='noopener noreferrer'
          onClick={installer}
          className='flex-1 rounded-full px-4 py-2.5 text-center text-sm font-bold'
          style={{ background: '#e8c06a', color: '#101728' }}
        >
          Installer l’appli
        </a>
        <button
          type='button'
          onClick={plusTard}
          className='rounded-full px-4 py-2.5 text-sm font-semibold'
          style={{ border: '1px solid rgba(243,236,221,.3)' }}
        >
          Plus tard
        </button>
      </div>
    </div>
  );
}
