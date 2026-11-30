'use client';

import { useEffect, useState } from 'react';
import { PiTrophyDuotone } from 'react-icons/pi';
import { getAccessToken } from '@/utils/access';

// A band at the top of the library that brings readers to the reading
// challenge (lisetlead.com/defi). Signed-in readers see their points and rank.

type Moi = {
  points: number;
  rang: number | null;
  minutesAujourdhui: number;
  horsConcours: boolean;
};

const DefiBandeau = () => {
  const [moi, setMoi] = useState<Moi | null>(null);
  const [enCours, setEnCours] = useState(true);
  const [seuil, setSeuil] = useState(15);

  useEffect(() => {
    let annule = false;
    void (async () => {
      const token = await getAccessToken().catch(() => null);
      try {
        const r = await fetch('/api/defi/classement', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        if (!r.ok || annule) return;
        const d = (await r.json()) as {
          manche: { enCours: boolean };
          bareme: { seuilJour: number };
          moi: Moi | null;
        };
        setEnCours(d.manche.enCours);
        setSeuil(d.bareme.seuilJour);
        setMoi(d.moi);
      } catch {
        // The band stays as a plain invitation.
      }
    })();
    return () => {
      annule = true;
    };
  }, []);

  if (!enCours) return null;
  const reste = moi ? Math.max(0, seuil - moi.minutesAujourdhui) : 0;
  const detail = !moi
    ? 'Chaque minute de lecture compte. Les 3 premiers gagnent un livre conseillé par Kevin Trudeau.'
    : moi.horsConcours
      ? `${moi.points} points · hors concours`
      : `${moi.points} points${moi.rang ? ` · ${moi.rang}${moi.rang === 1 ? 'er' : 'e'}` : ''}${
          reste > 0 ? ` · encore ${reste} min aujourd’hui pour +20` : ' · bonus du jour gagné'
        }`;

  return (
    <a
      href='/defi'
      data-lel='defi_bandeau'
      className='mx-4 mb-1 mt-3 flex items-center gap-3 rounded-2xl bg-[#101728] px-4 py-3 text-[#f3ecdd] sm:mx-5'
    >
      <PiTrophyDuotone className='h-7 w-7 shrink-0 text-[#e8c06a]' aria-hidden />
      <span className='min-w-0 flex-1'>
        <span className='block text-sm font-bold'>Le défi lecture du mois</span>
        <span className='block truncate text-xs text-[#f3ecdd]/75'>{detail}</span>
      </span>
      <span className='shrink-0 text-xs font-semibold text-[#e8c06a]'>Classement</span>
    </a>
  );
};

export default DefiBandeau;
