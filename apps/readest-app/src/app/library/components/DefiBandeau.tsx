'use client';

import { useEffect, useState } from 'react';
import { PiTrophyDuotone } from 'react-icons/pi';
import { getAccessToken } from '@/utils/access';
import { GAGNANTS, JOURS_POUR_GAGNER } from '@/libs/ouiread/defi';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import { ourApiUrl } from '@/services/environment';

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
  // Those the store apps welcomed with the guided month have their own daily
  // meeting: the challenge is left to its page.
  const [accueil, setAccueil] = useState(MOIS_POSSIBLE);

  useEffect(() => {
    if (!MOIS_POSSIBLE) return;
    void import('@/utils/moisAppli').then((m) => setAccueil(!!m.lireMois()?.accueil));
  }, []);

  useEffect(() => {
    let annule = false;
    void (async () => {
      const token = await getAccessToken().catch(() => null);
      try {
        const r = await fetch(ourApiUrl('/api/defi/classement'), {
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

  if (!enCours || accueil) return null;
  const reste = moi ? Math.max(0, seuil - moi.minutesAujourdhui) : 0;
  const detail = !moi
    ? // Somebody who found the app in a store does not know Kevin Trudeau.
      `Chaque minute compte. Les ${GAGNANTS} premiers gagnent un livre${MOIS_POSSIBLE ? '' : ' conseillé par Kevin Trudeau'}, avec au moins ${JOURS_POUR_GAGNER} jours de lecture.`
    : moi.horsConcours
      ? `${moi.points} points · hors concours`
      : `${moi.points} points${moi.rang ? ` · ${moi.rang}${moi.rang === 1 ? 'er' : 'e'}` : ''}${
          reste > 0 ? ` · encore ${reste} min aujourd’hui pour +20` : ' · bonus du jour gagné'
        }`;

  return (
    <a
      href='/defi'
      data-lel='defi_bandeau'
      className='mx-4 mb-1 mt-3 grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 rounded-2xl bg-[#101728] px-4 py-3 text-[#f3ecdd] sm:mx-5'
    >
      {/* The whole sentence rather than a cut one on a phone (audit of 30 Nov
          2026: at 375 px the prize disappeared behind « … »). It runs under the
          trophy, the title and « Classement », over the band's full width: two
          lines at 360 and 375 px. */}
      <PiTrophyDuotone className='h-7 w-7 shrink-0 text-[#e8c06a]' aria-hidden />
      <span className='min-w-0 text-sm font-bold'>Le défi lecture du mois</span>
      <span className='shrink-0 text-xs font-semibold text-[#e8c06a]'>Classement</span>
      <span className='col-span-3 text-xs leading-snug text-[#f3ecdd]/75'>{detail}</span>
    </a>
  );
};

export default DefiBandeau;
