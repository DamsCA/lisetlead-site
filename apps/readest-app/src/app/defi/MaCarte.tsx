'use client';

import clsx from 'clsx';
import { LuCheck } from 'react-icons/lu';
import { IconFlame } from '@/components/icons/lisetlead';
import {
  aujourdhui,
  enDate,
  jourDesMois,
  type Manche,
  moisOffert,
  peutGagner,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import { BoutonInscription } from './BoutonInscription';
import { ChampPseudo } from './ChampPseudo';
import { DixJours } from './DixJours';
import { enPoints, FEU, pluriel } from './lecteurs';
import { type Moi, NOM, type Reponse, Visage } from './pieces';
import RappelDefi from './RappelDefi';

const rangEcrit = (n: number) => (
  <>
    {n}
    <sup className='text-[0.55em] font-semibold'>{n === 1 ? 'er' : 'e'}</sup>
  </>
);
const LETTRES = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
const DIAMETRE = 2 * Math.PI * 15;

/** How far the reader is from the days that win, and what they win. */
const MesJours = ({ moi, manche, total }: { moi: Moi; manche: Manche; total: number }) => {
  const faits = Math.min(moi.joursLus, total);
  const manque = total - faits;
  const mois = moisOffert(manche);
  return (
    <div className='mt-4 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-[#e8c06a]/45'>
      <p className='font-display text-lg font-bold leading-tight'>
        {faits} {faits > 1 ? 'jours' : 'jour'} sur {total}
      </p>
      <div className='mt-3'>
        <DixJours faits={faits} total={total} />
      </div>
      <p className='mt-3 text-sm leading-snug text-[#f3ecdd]/80'>
        {manque > 0
          ? `Encore ${pluriel(manque, 'jour')} à ${SEUIL_JOUR} minutes, et ${
              mois ? 'votre mois de Lis et Lead Plus est gagné' : 'vous pouvez gagner un livre'
            }.`
          : mois
            ? `Votre mois de Lis et Lead Plus est gagné : vous le recevez le ${enDate(jourDesMois(manche))}. Les premiers gagnent aussi un livre.`
            : 'Vos jours sont faits. Les premiers du classement gagnent un livre.'}
      </p>
    </div>
  );
};

/** The reader's own card: who and which place, the days that win, the week, today. */
export const MaCarte = ({
  moi,
  donnees,
  recharger,
}: {
  moi: Moi;
  donnees: Reponse;
  recharger: () => void;
}) => {
  const { manche, participants } = donnees;
  const { seuilJour: seuil, bonusJour: bonus = 20, joursPourGagner: total = 0 } = donnees.bareme;
  const avant = !!manche.avant;
  const minutes = moi.minutesAujourdhui;
  const manque = Math.max(0, seuil - minutes);
  const part = seuil > 0 ? Math.min(1, minutes / seuil) : 0;
  const peutEncore = peutGagner(manche, aujourdhui(), {
    joursLus: moi.joursLus,
    luAujourdhui: minutes >= seuil,
  });
  const place = moi.avance
    ? `${enPoints(moi.avance)} d’avance sur le deuxième.`
    : moi.pourPasser && moi.rang
      ? `Encore ${enPoints(moi.pourPasser)} pour gagner une place.`
      : null;
  return (
    <>
      <div className='flex items-center gap-3'>
        <Visage
          ligne={{ pseudo: moi.pseudo ?? 'Vous', avatar: moi.avatar }}
          taille='h-12 w-12 text-xl'
          anneau='#e8c06a'
        />
        <div className='min-w-0 flex-1'>
          <p className={clsx(NOM, 'text-xl leading-tight')}>{moi.pseudo ?? 'Vous'}</p>
          <p className='text-sm tabular-nums text-[#f3ecdd]/75'>
            {!avant
              ? enPoints(moi.points)
              : moi.inscrit
                ? 'Vous participez'
                : `Départ le ${enDate(manche.debut)}`}
          </p>
        </div>
        <p className='shrink-0 text-end leading-tight'>
          {avant ? (
            moi.inscrit && (
              <span className='lel-coche flex h-10 w-10 items-center justify-center rounded-full bg-[#e8c06a] text-[#101728]'>
                <LuCheck strokeWidth={3.25} className='h-6 w-6' aria-hidden='true' />
              </span>
            )
          ) : moi.horsConcours ? (
            <span className='text-sm font-semibold'>Hors concours</span>
          ) : moi.rang ? (
            <>
              <span className='font-display text-3xl font-bold leading-none text-[#e8c06a]'>
                {rangEcrit(moi.rang)}
              </span>
              <span className='block text-xs text-[#f3ecdd]/70'>sur {participants}</span>
            </>
          ) : (
            <span className='text-sm font-semibold'>Pas encore classé</span>
          )}
        </p>
      </div>
      {avant && moi.inscrit && (
        <p className='mt-3 text-sm font-medium leading-snug text-[#f3ecdd]/85'>
          Départ le {enDate(manche.debut)} : tout le monde part de zéro.
        </p>
      )}
      {avant && !moi.inscrit && (
        <div className='mt-4'>
          <BoutonInscription connecte onInscrit={recharger} />
        </div>
      )}
      {!avant && place && <p className='mt-3 text-sm font-medium text-[#f3ecdd]/85'>{place}</p>}
      {manche.enCours && total > 0 && peutEncore && (
        <MesJours moi={moi} manche={manche} total={total} />
      )}

      {(avant || manche.enCours) && (
        <div className='mt-4 rounded-2xl bg-white/[0.06] p-4'>
          <p className='flex items-center gap-2 font-semibold'>
            <IconFlame
              size={20}
              aria-hidden='true'
              style={{ color: moi.serie > 0 ? FEU : 'rgba(243,236,221,0.4)' }}
            />
            {moi.serie > 0
              ? `${pluriel(moi.serie, 'jour')} d’affilée`
              : 'Votre série commence aujourd’hui'}
          </p>
          {!!moi.semaine?.length && (
            <ol className='mt-3 grid grid-cols-7 justify-items-center'>
              {moi.semaine.map(({ jour, lu }, i) => {
                const aujourdhui = i === moi.semaine!.length - 1;
                return (
                  <li key={jour} className='flex flex-col items-center gap-1.5'>
                    <span
                      className={clsx(
                        'text-[11px] leading-none',
                        aujourdhui ? 'font-bold text-[#e8c06a]' : 'text-[#f3ecdd]/65',
                      )}
                    >
                      {LETTRES[new Date(`${jour}T12:00:00Z`).getUTCDay()]}
                    </span>
                    <span
                      className={clsx(
                        'relative flex h-8 w-8 items-center justify-center rounded-full',
                        lu ? 'bg-[#e8c06a] text-[#101728]' : 'bg-white/10 text-[#f3ecdd]/30',
                      )}
                    >
                      <IconFlame size={18} aria-hidden='true' />
                      {aujourdhui && !lu && (
                        <svg
                          viewBox='0 0 32 32'
                          aria-hidden='true'
                          className='absolute inset-0 -rotate-90'
                        >
                          <circle
                            cx='16'
                            cy='16'
                            r='15'
                            fill='none'
                            stroke='#e8c06a'
                            strokeWidth='2'
                            strokeLinecap='round'
                            strokeDasharray={`${part * DIAMETRE} ${DIAMETRE}`}
                          />
                        </svg>
                      )}
                      <span className='sr-only'>{lu ? 'lu' : 'pas encore lu'}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          <p className='mt-3 text-sm leading-snug text-[#f3ecdd]/80'>
            {manque > 0
              ? `Aujourd’hui : ${pluriel(minutes, 'minute')} sur ${seuil}. Encore ${pluriel(manque, 'minute')} pour ${avant ? 'votre série' : `vos ${bonus} points du jour`}.`
              : avant
                ? `Vos ${seuil} minutes du jour sont faites.`
                : `Vos ${bonus} points du jour sont à vous. Chaque minute de plus compte.`}
          </p>
        </div>
      )}

      {!moi.pseudo && (!avant || moi.inscrit) && <ChampPseudo onChoisi={recharger} />}
      {(!avant || moi.inscrit) && (
        <>
          <a
            href='/library'
            className='mt-4 flex h-12 items-center justify-center rounded-full bg-[#e8c06a] text-[15px] font-bold text-[#101728] hover:bg-[#f0cd80]'
          >
            Lire maintenant
          </a>
          <RappelDefi />
        </>
      )}
      <style>{COCHE}</style>
    </>
  );
};

const COCHE = `
@media (prefers-reduced-motion: no-preference) {
  .lel-coche { animation: lel-coche .5s cubic-bezier(.2, 1.6, .4, 1) both; }
}
@keyframes lel-coche { from { transform: scale(0); } to { transform: scale(1); } }
`;
