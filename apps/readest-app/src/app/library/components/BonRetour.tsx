'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getSubscriptionPlan } from '@/utils/access';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useLibraryStore } from '@/store/libraryStore';
import { isWebAppPlatform } from '@/services/environment';
import { mesurer } from '@/utils/mesure';
import { navigateToReader } from '@/utils/nav';
import { PSEUDO_CHOISI, pseudoEnAttente } from '../utils/tutoriel';

// A reader who signed up on another day and comes back (owner's ask, 29 Nov
// 2026: « il faut récupérer ceux qui sont déjà inscrits… par l'appli »). One tap
// takes him back into his book, where the reading — and the moment Plus is
// offered — happens. At most once a day, after the pseudo window.

const PAUSE_MS = 20 * 3600 * 1000;
const CLE = 'lel-bon-retour';
const COMPTE_ANCIEN_MS = 12 * 3600 * 1000;

export default function BonRetour() {
  const { user, token } = useAuth();
  const router = useAppRouter();
  const library = useLibraryStore((s) => s.library);
  const [pret, setPret] = useState(false);
  const [ferme, setFerme] = useState(false);

  const livre = useMemo(
    () =>
      library
        .filter((b) => !b.deletedAt)
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0],
    [library],
  );

  useEffect(() => {
    // Free readers only: a subscriber is already where we want him.
    if (!user || !token || !isWebAppPlatform() || getSubscriptionPlan(token) !== 'free') return;
    const cree = Date.parse(user.created_at ?? '');
    if (!cree || Date.now() - cree < COMPTE_ANCIEN_MS) return;
    try {
      if (Date.now() - Number(localStorage.getItem(CLE) || 0) < PAUSE_MS) return;
    } catch {
      return;
    }
    if (!pseudoEnAttente()) {
      setPret(true);
      return;
    }
    const suite = () => setPret(true);
    window.addEventListener(PSEUDO_CHOISI, suite);
    return () => window.removeEventListener(PSEUDO_CHOISI, suite);
  }, [user, token]);

  const visible = pret && !ferme && !!livre;

  useEffect(() => {
    if (!visible) return;
    try {
      localStorage.setItem(CLE, String(Date.now()));
    } catch {
      // Private mode: shown again next time, nothing else.
    }
    mesurer('retour_vu');
  }, [visible]);

  if (!visible || !livre) return null;

  return (
    <div
      data-lel-carte-bas
      className='fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl p-4 shadow-xl'
      style={{ background: '#101728', color: '#f3ecdd', border: '1px solid rgba(232,192,106,.45)' }}
      role='status'
    >
      <p className='text-xs font-bold uppercase tracking-widest' style={{ color: '#e8c06a' }}>
        Bon retour
      </p>
      <p className='mt-1 text-base font-semibold' style={{ color: '#f3d48d' }}>
        « {livre.title} » vous attend
      </p>
      <p className='mt-1 text-sm opacity-90'>
        Reprenez là où vous vous êtes arrêté : Lis et Lead peut vous le lire à voix haute, en
        français.
      </p>
      <div className='mt-3 flex items-center gap-3'>
        <button
          type='button'
          className='min-h-11 flex-1 rounded-full text-sm font-bold'
          style={{ background: '#e8c06a', color: '#101728' }}
          onClick={() => {
            mesurer('retour_repris');
            setFerme(true);
            navigateToReader(router, [livre.hash]);
          }}
        >
          Reprendre ma lecture
        </button>
        <button
          type='button'
          className='min-h-11 px-3 text-sm opacity-75'
          onClick={() => setFerme(true)}
        >
          Plus tard
        </button>
      </div>
    </div>
  );
}
