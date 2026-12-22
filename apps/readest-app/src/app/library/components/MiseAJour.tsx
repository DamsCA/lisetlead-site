'use client';

import { useEffect, useState } from 'react';
import { ourApiUrl } from '@/services/environment';
import type { VersionsAppli } from '@/libs/ouiread/versionsAppli';
import { mesurer } from '@/utils/mesure';
import { APP_STORE } from '@/utils/notifications';
import { openExternalUrl } from '@/utils/open';
import { GOOGLE_PLAY } from '../utils/appliAndroid';
import {
  CLE_MISE_A_JOUR,
  type EtatMiseAJour,
  PAUSE_BOUTIQUE_MS,
  PAUSE_PLUS_TARD_MS,
  aAnnoncer,
} from '../utils/miseAJour';
import { pseudoEnAttente, tutorielOuvert } from '../utils/tutoriel';

// Announces a new version inside the phone apps (owner's ask, 22 Dec 2026: « un
// utilisateur normal ne saura jamais qu'il y a une mise à jour »). At each opening,
// and each time the app comes back to the front, the version installed is compared
// with the one its store offers (/api/appli/version). Store apps only: the site is
// always up to date, and must never push a download (helpers/updater.ts).

const BOUTIQUES = {
  playstore: { nom: 'android', page: GOOGLE_PLAY },
  appstore: { nom: 'ios', page: APP_STORE },
} as const;

const boutique = () =>
  BOUTIQUES[process.env['NEXT_PUBLIC_DIST_CHANNEL'] as keyof typeof BOUTIQUES] ?? null;

const lire = (): EtatMiseAJour => {
  try {
    const e = JSON.parse(localStorage.getItem(CLE_MISE_A_JOUR) || '{}') as EtatMiseAJour;
    return e && typeof e === 'object' ? e : {};
  } catch {
    return {};
  }
};

const occupe = () =>
  tutorielOuvert() ||
  pseudoEnAttente() ||
  !!document.querySelector('[aria-modal="true"], [data-lel-carte-bas]:not([data-lel-maj])');

/** The store's version when it is to be announced, else null. */
const chercher = async (nom: keyof VersionsAppli) => {
  try {
    // The version of the app itself (1.1.x), which only its shell knows:
    // package.json keeps the reader's own numbering.
    const { getVersion } = await import('@tauri-apps/api/app');
    const [ici, r] = await Promise.all([getVersion(), fetch(ourApiUrl('/api/appli/version'))]);
    if (!r.ok) return null;
    const enBoutique = ((await r.json()) as VersionsAppli)[nom];
    return aAnnoncer(ici, enBoutique, lire(), Date.now()) ? enBoutique : null;
  } catch {
    return null; // Offline: asked again at the next opening.
  }
};

export default function MiseAJour() {
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    const ici = boutique();
    if (!ici) return;
    let fini = false;
    let minuterie = 0;
    const verifier = async () => {
      window.clearTimeout(minuterie);
      const nouvelle = await chercher(ici.nom);
      if (fini || !nouvelle) return;
      let essais = 0;
      const attendre = () => {
        if (fini) return;
        if (occupe()) {
          if (++essais < 60) minuterie = window.setTimeout(attendre, 2000);
          return;
        }
        setVersion((avant) => {
          if (!avant) mesurer('maj_appli_vue');
          return nouvelle;
        });
      };
      window.clearTimeout(minuterie);
      minuterie = window.setTimeout(attendre, 1500);
    };
    const auRetour = () => {
      if (document.visibilityState === 'visible') void verifier();
    };
    void verifier();
    document.addEventListener('visibilitychange', auRetour);
    return () => {
      fini = true;
      window.clearTimeout(minuterie);
      document.removeEventListener('visibilitychange', auRetour);
    };
  }, []);

  if (!version) return null;

  const fermer = (pause: number) => {
    try {
      const etat: EtatMiseAJour = { version, jusqua: Date.now() + pause };
      localStorage.setItem(CLE_MISE_A_JOUR, JSON.stringify(etat));
    } catch {
      // No storage: announced again at the next opening.
    }
    setVersion(null);
  };

  const mettreAJour = () => {
    mesurer('maj_appli_ouverte');
    const ici = boutique();
    if (ici) openExternalUrl(ici.page);
    fermer(PAUSE_BOUTIQUE_MS);
  };

  return (
    <div
      data-lel-carte-bas
      data-lel-maj
      className='fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl p-4 shadow-xl'
      style={{ background: '#101728', color: '#f3ecdd', border: '1px solid rgba(232,192,106,.45)' }}
      role='status'
    >
      <p className='text-xs font-bold uppercase tracking-widest' style={{ color: '#e8c06a' }}>
        Mise à jour
      </p>
      <p className='mt-1 text-base font-semibold' style={{ color: '#f3d48d' }}>
        Une nouvelle version de Lis et Lead est disponible
      </p>
      <p className='mt-1 text-sm opacity-85'>
        Mettez l’appli à jour pour profiter des dernières améliorations. Vos livres et vos points du
        défi restent en place.
      </p>
      <div className='mt-3 flex gap-2'>
        <button
          type='button'
          onClick={mettreAJour}
          className='flex-1 rounded-full px-4 py-2.5 text-center text-sm font-bold'
          style={{ background: '#e8c06a', color: '#101728' }}
        >
          Mettre à jour
        </button>
        <button
          type='button'
          onClick={() => fermer(PAUSE_PLUS_TARD_MS)}
          className='rounded-full px-4 py-2.5 text-sm font-semibold'
          style={{ border: '1px solid rgba(243,236,221,.3)' }}
        >
          Plus tard
        </button>
      </div>
    </div>
  );
}
