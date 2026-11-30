'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { getAccessToken } from '@/utils/access';
import { getAPIBaseUrl, isWebAppPlatform } from '@/services/environment';

// The reminder of a free trial of Plus ending soon (owner's plan, 29 Nov 2026:
// « un rappel avant le premier prélèvement »). Shown in the library during the
// last 3 days of the trial; a tap opens the account page, where the subscription
// is managed.

const RAPPEL_MS = 3 * 86_400_000;

export default function FinEssai() {
  const { user } = useAuth();
  const [fin, setFin] = useState<Date | null>(null);

  useEffect(() => {
    if (!user || !isWebAppPlatform()) return;
    let annule = false;
    void (async () => {
      try {
        const token = await getAccessToken();
        if (!token) return;
        const r = await fetch(`${getAPIBaseUrl()}/stripe/essai`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const d = (await r.json().catch(() => ({}))) as { finEssai?: string | null };
        if (annule || !r.ok || !d.finEssai) return;
        const date = new Date(d.finEssai);
        const reste = date.getTime() - Date.now();
        if (reste > 0 && reste <= RAPPEL_MS) setFin(date);
      } catch {
        // No reminder this time; Stripe's own page and receipt still say it.
      }
    })();
    return () => {
      annule = true;
    };
  }, [user]);

  if (!fin) return null;
  const jour = fin.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <a
      href='/user'
      data-lel-carte-bas
      className='fixed inset-x-3 bottom-3 z-40 mx-auto block max-w-md rounded-2xl px-4 py-3 text-center text-sm shadow-lg'
      style={{ background: '#101728', color: '#f3ecdd', border: '1px solid rgba(232,192,106,.45)' }}
    >
      Votre essai gratuit de Plus se termine {jour}. Ensuite, votre abonnement Plus commence : il se
      gère depuis votre compte.
    </a>
  );
}
