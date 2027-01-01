'use client';

import { useCallback, useEffect, useState } from 'react';
import { PiTrophyDuotone } from 'react-icons/pi';
import {
  aujourdhui,
  avantLeDepart,
  enDate,
  GAGNANTS,
  JOURS_POUR_GAGNER,
  joursAvantLeDepart,
  joursPourGagner,
  mancheApres,
  mancheDu,
  moisOffert,
  peutGagner,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import { MOIS_POSSIBLE } from '@/libs/ouiread/mois/possible';
import { ourApiUrl } from '@/services/environment';
import { getAccessToken } from '@/utils/access';
import {
  COMPTE_POUR_LE_DEFI,
  inscrireAuDefi,
  noterDemande,
  reprendreInscription,
} from '@/utils/inscriptionDefi';

// A band at the top of the library that brings readers to the reading
// challenge (lisetlead.com/defi). Signed-in readers see their days, points and rank.
// While a month of Plus can be won, those who do not take part yet see that instead,
// with the button to sign up.

type Moi = {
  pseudo: string | null;
  points: number;
  rang: number | null;
  joursLus: number;
  minutesAujourdhui: number;
  horsConcours: boolean;
  inscrit?: boolean;
};

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const OR =
  'relative mt-3 inline-flex h-10 items-center rounded-full bg-[#e8c06a] px-5 text-sm font-bold text-[#101728] transition-transform active:scale-[0.97] disabled:opacity-60';

const DefiBandeau = () => {
  const [moi, setMoi] = useState<Moi | null>(null);
  /** Null until this device, then the server, have answered. */
  const [connecte, setConnecte] = useState<boolean | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Those the store apps welcomed with the guided month have their own daily
  // meeting: the challenge is left to its page.
  const [accueil, setAccueil] = useState(MOIS_POSSIBLE);

  useEffect(() => {
    if (!MOIS_POSSIBLE) return;
    void import('@/utils/moisAppli').then((m) => setAccueil(!!m.lireMois()?.accueil));
  }, []);

  const charger = useCallback(async () => {
    const token = await getAccessToken().catch(() => null);
    if (!token) {
      setConnecte(false);
      return;
    }
    // Back from making their account: they had tapped « Je m’inscris ».
    await reprendreInscription();
    try {
      const r = await fetch(ourApiUrl('/api/defi/classement'), {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (r.ok) setMoi(((await r.json()) as { moi: Moi | null }).moi);
    } catch {
      // The band stays as a plain invitation.
    }
    setConnecte(true);
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const jour = aujourdhui();
  const manche = mancheDu(jour);
  const avant = avantLeDepart(manche, jour);
  const offre = moisOffert(manche);
  const reste = Math.max(0, SEUIL_JOUR - (moi?.minutesAujourdhui ?? 0));
  const possible = peutGagner(manche, jour, {
    joursLus: moi?.joursLus,
    luAujourdhui: !reste,
  });
  const participe = !!moi && (!!moi.inscrit || moi.points > 0);

  // Nothing that would change under the reader's eyes.
  if (connecte === null || (accueil && !offre)) return null;

  const inscrire = async () => {
    setEnvoi(true);
    if (await inscrireAuDefi()) await charger();
    setEnvoi(false);
  };

  if (offre && possible && !participe) {
    return (
      <section className='relative mx-4 mb-2 mt-3 grid max-w-lg grid-cols-[auto_1fr] items-center gap-x-4 rounded-[1.4rem] bg-[#101728] bg-[radial-gradient(70%_120%_at_8%_45%,#2c4488_0%,rgba(44,68,136,0)_100%)] py-4 pe-4 ps-4 text-[#f3ecdd] ring-1 ring-[#e8c06a]/60 sm:mx-5'>
        <img
          src='/images/appli/cadeau.webp'
          alt=''
          width={292}
          height={594}
          className='h-28 w-auto drop-shadow-[0_0_6px_rgba(174,191,230,0.6)]'
        />
        <div className='min-w-0'>
          {/* The whole card leads to the challenge, the button signs up. */}
          <a
            href='/defi'
            data-lel='defi_bandeau'
            className='font-display block text-balance text-[1.1rem] font-bold leading-[1.15] after:absolute after:inset-0'
          >
            Gagnez 1 mois de Lis et Lead Plus
          </a>
          <p className='mt-1 text-[13px] leading-snug text-[#f3ecdd]/80'>
            Défi lecture : {SEUIL_JOUR} minutes par jour, {JOURS_POUR_GAGNER} jours.
            {avant && ` Départ le ${enDate(manche.debut)}.`}
          </p>
          {connecte && moi ? (
            <button type='button' disabled={envoi} onClick={() => void inscrire()} className={OR}>
              {envoi ? 'Un instant…' : 'Je m’inscris'}
            </button>
          ) : (
            <a
              href={COMPTE_POUR_LE_DEFI}
              onClick={noterDemande}
              data-lel='defi_inscription'
              className={OR}
            >
              Je m’inscris
            </a>
          )}
        </div>
      </section>
    );
  }

  const total = joursPourGagner(manche);
  const jours = moi?.joursLus ?? 0;
  const rang = moi?.rang ? ` · ${moi.rang}${moi.rang === 1 ? 'er' : 'e'}` : '';
  const { titre, detail, lien } = avant
    ? {
        titre: 'Vous participez au défi',
        detail: moi?.pseudo
          ? `Départ le ${enDate(manche.debut)}, dans ${pluriel(joursAvantLeDepart(manche, jour), 'jour')}.`
          : 'Choisissez le pseudo que les autres verront.',
        lien: moi?.pseudo ? 'Voir' : 'Choisir',
      }
    : !moi
      ? {
          titre: 'Le défi lecture du mois',
          detail: possible
            ? // Somebody who found the app in a store does not know Kevin Trudeau.
              `Lisez ${JOURS_POUR_GAGNER} jours dans le mois : les ${GAGNANTS} premiers gagnent un livre${MOIS_POSSIBLE ? '' : ' conseillé par Kevin Trudeau'}.`
            : `Le prochain commence le ${enDate(mancheApres(manche).debut)}.`,
          lien: 'Classement',
        }
      : {
          titre:
            total && possible
              ? `Défi lecture : ${pluriel(Math.min(jours, total), 'jour')} sur ${total}`
              : 'Le défi lecture du mois',
          detail:
            offre && total && jours >= total
              ? `Votre mois de Lis et Lead Plus est gagné · ${pluriel(moi.points, 'point')}${rang}`
              : `${pluriel(moi.points, 'point')}${moi.horsConcours ? ' · hors concours' : rang}${
                  reste > 0
                    ? ` · encore ${reste} min aujourd’hui pour +20`
                    : ' · bonus du jour gagné'
                }`,
          lien: 'Classement',
        };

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
      <span className='min-w-0 text-sm font-bold'>{titre}</span>
      <span className='shrink-0 text-xs font-semibold text-[#e8c06a]'>{lien}</span>
      <span className='col-span-3 text-xs leading-snug text-[#f3ecdd]/75'>{detail}</span>
    </a>
  );
};

export default DefiBandeau;
