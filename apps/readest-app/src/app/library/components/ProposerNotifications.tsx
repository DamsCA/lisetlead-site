'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { mesurer } from '@/utils/mesure';
import { eventDispatcher } from '@/utils/event';
import { activerNotifications, aLu, etatNotifications } from '@/utils/notifications';

// The notifications offered once the reader has read (owner's rule, 30 Nov
// 2026: asked on a gesture, after a first reading, never on arrival). Our own
// card first; the browser's window opens only on « Oui, me prévenir ». Waits
// until no other window or bottom card is showing. « Plus tard » hides it for a
// week, and three of them for good. Libs: utils/notifications.ts.

const CLE = 'lel-notif-plus-tard';
const PAUSE_MS = 7 * 86_400_000;
const REFUS_MAX = 3;

const refus = () => {
  try {
    const r = JSON.parse(localStorage.getItem(CLE) || '{}') as { n?: number; le?: number };
    return { n: r.n ?? 0, le: r.le ?? 0 };
  } catch {
    return { n: 0, le: 0 };
  }
};

const occupe = () =>
  !!document.querySelector('[aria-modal="true"], [data-lel-carte-bas]:not([data-lel-notif])');

export default function ProposerNotifications() {
  const { user } = useAuth();
  const [visible, setVisible] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!user || !aLu()) return;
    const r = refus();
    if (r.n >= REFUS_MAX || Date.now() - r.le < PAUSE_MS) return;
    let fini = false;
    let minuterie = 0;
    void etatNotifications().then((etat) => {
      if (fini || etat !== 'a_proposer') return;
      let essais = 0;
      const attendre = () => {
        if (fini) return;
        if (occupe()) {
          if (++essais < 60) minuterie = window.setTimeout(attendre, 2000);
          return;
        }
        setVisible(true);
        mesurer('notif_proposee');
      };
      minuterie = window.setTimeout(attendre, 4000);
    });
    return () => {
      fini = true;
      window.clearTimeout(minuterie);
    };
  }, [user]);

  if (!visible) return null;

  const plusTard = () => {
    const r = refus();
    try {
      localStorage.setItem(CLE, JSON.stringify({ n: r.n + 1, le: Date.now() }));
    } catch {
      // Private mode: offered again next time.
    }
    mesurer('notif_refusee');
    setVisible(false);
  };

  const oui = async () => {
    setEnvoi(true);
    const resultat = await activerNotifications();
    setEnvoi(false);
    if (resultat === 'actives') {
      mesurer('notif_acceptee');
      eventDispatcher.dispatch('toast', {
        type: 'success',
        message: 'C’est noté : votre rappel arrivera ici, une fois par jour au plus.',
        timeout: 4000,
      });
      setVisible(false);
    } else if (resultat === 'refusees') {
      plusTard();
    } else {
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: 'Les rappels n’ont pas pu être activés. Réessayez depuis votre compte.',
        timeout: 4000,
      });
      setVisible(false);
    }
  };

  return (
    <div
      data-lel-carte-bas
      data-lel-notif
      className='fixed inset-x-3 bottom-3 z-40 mx-auto max-w-md rounded-2xl p-4 shadow-xl'
      style={{ background: '#101728', color: '#f3ecdd', border: '1px solid rgba(232,192,106,.45)' }}
      role='status'
    >
      <p className='text-xs font-bold uppercase tracking-widest' style={{ color: '#e8c06a' }}>
        Défi lecture
      </p>
      <p className='mt-1 text-base font-semibold' style={{ color: '#f3d48d' }}>
        On vous fait signe chaque jour ?
      </p>
      <p className='mt-1 text-sm opacity-85'>
        Un petit rappel, une fois par jour au plus, pour garder votre série et vos points. Vous
        pourrez couper quand vous voulez dans votre compte.
      </p>
      <div className='mt-3 flex gap-2'>
        <button
          type='button'
          disabled={envoi}
          onClick={() => void oui()}
          className='flex-1 rounded-full px-4 py-2.5 text-sm font-bold'
          style={{ background: '#e8c06a', color: '#101728' }}
        >
          {envoi ? 'Un instant…' : 'Oui, me prévenir'}
        </button>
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
