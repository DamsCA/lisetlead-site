'use client';

import { useEffect } from 'react';
import { useReaderStore } from '@/store/readerStore';
import { eventDispatcher } from '@/utils/event';
import { getAccessToken } from '@/utils/access';
import { ourApiUrl } from '@/services/environment';
import { CLE_A_LU } from '@/utils/notifications';
import { noterLecture } from '@/utils/rappelAppli';

// The reading challenge's counter in the web reader (libs/ouiread/defi.ts).
// Once a minute, if the book is really being read (a page turned in the last
// three minutes, tab in front) or listened to (the voice is playing), it tells
// the server, which keeps its own clock and caps (api/defi/minute). When a book
// reaches its end, it asks for the finished-book bonus (api/defi/livre).
// Readers without an account are not counted: nothing is sent.

const TOUR_MS = 60_000;
const VERIFICATION_MS = 10_000;
const LECTURE_ACTIVE_MS = 3 * 60_000;
const FIN_DU_LIVRE = 0.95;
const DEMANDER_ENCORE = ['trop_court', 'reessayer', 'inconnu'];

const hashDe = (bookKey: string) => bookKey.split('-')[0] ?? '';

const envoyer = async (chemin: string, corps: unknown) => {
  const token = await getAccessToken();
  if (!token) return null;
  try {
    // The phone app has no server behind it: without ourApiUrl its minutes were
    // asked of its own files and lost (22 Dec 2026).
    const r = await fetch(ourApiUrl(chemin), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(corps),
    });
    return (await r.json().catch(() => null)) as Record<string, unknown> | null;
  } catch {
    return null;
  }
};

const DefiLecture = () => {
  useEffect(() => {
    const positions = new Map<string, string>();
    let derniereLecture = 0;
    let livreLu = '';
    let ecoute: string | null = null;
    // Finished books asked for, and when (a « too short » answer is asked again later).
    const finis = new Map<string, number>();

    const surVoix = (event: Event) => {
      const detail = (event as CustomEvent).detail as { bookKey?: string; state?: string };
      ecoute = detail?.state === 'playing' && detail.bookKey ? detail.bookKey : null;
    };
    eventDispatcher.on('tts-playback-state', surVoix);

    const verifier = () => {
      const { bookKeys, getProgress } = useReaderStore.getState();
      for (const key of bookKeys) {
        const p = getProgress(key);
        if (!p?.location) continue;
        const avant = positions.get(key);
        positions.set(key, p.location);
        if (avant !== undefined && avant !== p.location) {
          derniereLecture = Date.now();
          livreLu = key;
        }
        const hash = hashDe(key);
        const demande = finis.get(hash);
        if (
          p.fraction >= FIN_DU_LIVRE &&
          (demande === undefined || (demande > 0 && Date.now() - demande > 5 * 60_000))
        ) {
          finis.set(hash, Date.now());
          void envoyer('/api/defi/livre', { livre: hash }).then((r) => {
            // Asked again five minutes later when too short, when the server
            // was busy, or when the book had not reached the account yet.
            if (!DEMANDER_ENCORE.includes(String(r?.['raison']))) finis.set(hash, 0);
            if (r?.['compte']) {
              eventDispatcher.dispatch('toast', {
                type: 'success',
                message: 'Livre terminé : +50 points au défi lecture',
                timeout: 4000,
              });
            }
          });
        }
      }
    };

    const tour = () => {
      const lit =
        document.visibilityState === 'visible' && Date.now() - derniereLecture < LECTURE_ACTIVE_MS;
      if (!ecoute && !lit) return;
      const key = ecoute ?? livreLu;
      void envoyer('/api/defi/minute', {
        livre: hashDe(key),
        mode: ecoute ? 'ecoute' : 'lecture',
      }).then((r) => {
        // The day's 15 minutes done: the phone app drops this evening's reminder.
        void noterLecture(Number(r?.['minutes'] ?? 0));
        // A first counted minute: the library may now offer the daily reminder.
        if (!r?.['compte']) return;
        try {
          localStorage.setItem(CLE_A_LU, '1');
        } catch {
          // Private mode: the reminder is simply not offered.
        }
      });
    };

    verifier();
    const v = window.setInterval(verifier, VERIFICATION_MS);
    const t = window.setInterval(tour, TOUR_MS);
    return () => {
      window.clearInterval(v);
      window.clearInterval(t);
      eventDispatcher.off('tts-playback-state', surVoix);
    };
  }, []);
  return null;
};

export default DefiLecture;
