import { useEffect, useState } from 'react';
import { chercherEcrans, ECRANS_RENOUVELABLES, ecransDebout, prendreEcrans } from '@/utils/ecrans';

// When the store apps take their new screens (utils/ecrans.ts). They come at the next opening
// by themselves; here, the two moments when waiting for it would be a pity:
// - the very first opening, so that a newcomer is not shown a welcome that has changed since;
// - the library, when the reader is back after a long time: a phone keeps the app open for days.

const CLE = 'lel-ecrans-vus';
/** A newcomer is not kept waiting longer than this. */
const PREMIERE_ATTENTE_MS = 4000;
const LONGUE_ABSENCE_MS = 20 * 60 * 1000;
/** Time for a reminder just tapped to open its page, or for the reader to touch something. */
const CALME_MS = 2500;
/** On screen this long without the « Oops! » page: they work. */
const DEBOUT_MS = 2000;

const premiereOuverture = () => {
  try {
    if (localStorage.getItem(CLE)) return false;
    localStorage.setItem(CLE, '1');
    return true;
  } catch {
    return false;
  }
};

/** The library: also at « / », where the app opens (app/page.tsx). */
const tranquille = () =>
  /^\/(library.*)?$/.test(window.location.pathname) &&
  navigator.mediaSession?.playbackState !== 'playing' &&
  !document.querySelector('[aria-modal="true"], [data-lel-carte-bas]');

/** `demarre`: the reader's engine is up. Returns false while newer screens are awaited. */
export const useEcrans = (demarre: boolean) => {
  const [pret, setPret] = useState(!ECRANS_RENOUVELABLES);

  useEffect(() => {
    if (!ECRANS_RENOUVELABLES) return;
    let fini = false;
    const regarder = async () => {
      if (!premiereOuverture()) return false;
      const attente = new Promise<boolean>((r) => setTimeout(() => r(false), PREMIERE_ATTENTE_MS));
      return (await Promise.race([chercherEcrans(), attente])) && prendreEcrans();
    };
    void regarder().then((parti) => {
      if (!fini && !parti) setPret(true);
    });
    return () => {
      fini = true;
    };
  }, []);

  useEffect(() => {
    if (!ECRANS_RENOUVELABLES || !demarre || !pret) return;
    const minuterie = setTimeout(() => {
      if (!document.querySelector('[data-lel-oops]')) ecransDebout();
    }, DEBOUT_MS);
    return () => clearTimeout(minuterie);
  }, [demarre, pret]);

  useEffect(() => {
    if (!ECRANS_RENOUVELABLES) return;
    let partiA = 0;
    let touche = false;
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const toucher = () => {
      touche = true;
    };
    const auRetour = () => {
      clearTimeout(minuterie);
      if (document.visibilityState !== 'visible') {
        partiA = Date.now();
        return;
      }
      const longue = partiA > 0 && Date.now() - partiA > LONGUE_ABSENCE_MS;
      touche = false;
      minuterie = setTimeout(async () => {
        if (longue && !touche && tranquille() && (await prendreEcrans())) return;
        void chercherEcrans();
      }, CALME_MS);
    };
    document.addEventListener('visibilitychange', auRetour);
    window.addEventListener('pointerdown', toucher, true);
    return () => {
      clearTimeout(minuterie);
      document.removeEventListener('visibilitychange', auRetour);
      window.removeEventListener('pointerdown', toucher, true);
    };
  }, []);

  return pret;
};
