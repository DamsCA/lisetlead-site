import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { LuBell, LuBookOpen, LuCheck, LuLock, LuPlay } from 'react-icons/lu';
import { jourIci } from '@/libs/ouiread/rappel';
import { MOIS, NB_SEANCES, SEANCE_OFFERTE, seance } from '@/libs/ouiread/mois/mois';
import {
  actionADemander,
  type EtatMois,
  faiteLe,
  nbFaits,
  prochaine,
  serie,
} from '@/libs/ouiread/mois/progression';
import { debutDeLaFin, jourEnMots, suiteEssai } from '@/libs/ouiread/mois/rappels';
import {
  autreBoutique,
  gererAbonnement,
  NOM_BOUTIQUE,
  pourArreterAilleurs,
  pourNeRienPayer,
  tropTardPourArreter,
} from '@/libs/payment/iap/boutiqueAppli';
import { noterFinDite } from '@/utils/moisRappel';
import { etatRappel } from '@/utils/rappelAppli';
import { Couverture } from './Accueil';
import { BoutonOr, Cadre, useRetour } from './pieces';
import { heureEnMots } from './Suite';

// The month, at each opening: today's session first, then the thirty.

const Carte: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className,
}) => (
  <section
    className={clsx(
      'rounded-[1.6rem] bg-white/[0.07] p-5 shadow-[inset_0_0_0_1px_rgba(243,236,221,0.09)]',
      className,
    )}
  >
    {children}
  </section>
);

const FinEssai: React.FC<{ essai: NonNullable<EtatMois['essai']>; tard: boolean }> = ({
  essai: { fin, prix, arrete, chez },
  tard,
}) => {
  const jour = jourEnMots(new Date(fin));
  const ailleurs = autreBoutique(chez);
  const quoiFaire = () => {
    if (ailleurs) return tard ? pourArreterAilleurs(ailleurs) : pourNeRienPayer(ailleurs);
    return tard
      ? 'Pour arrêter votre abonnement, touchez le bouton.'
      : pourNeRienPayer(chez, 'avec ce bouton');
  };
  return (
    <Carte className='mt-5'>
      <h2 className='text-balance text-lg font-bold leading-snug'>
        {arrete ? 'Votre essai est arrêté.' : `Votre essai se termine le ${jour}.`}
      </h2>
      <p className='mt-1.5 text-[15px] leading-relaxed text-[#f3ecdd]/80'>
        {arrete
          ? `${tard ? '' : 'Vous ne paierez rien. '}Vos séances restent ouvertes jusqu’au ${jour}.`
          : `${suiteEssai(prix)} ${quoiFaire()}`}
      </p>
      {!arrete && !ailleurs && (
        <button
          type='button'
          onClick={() => void gererAbonnement()}
          className='mt-3 min-h-12 w-full rounded-full text-[15px] font-semibold text-[#f3d48d] shadow-[inset_0_0_0_1.5px_rgba(232,192,106,0.55)]'
        >
          Arrêter dans {NOM_BOUTIQUE}
        </button>
      )}
    </Carte>
  );
};

export const Programme: React.FC<{
  etat: EtatMois;
  plus: boolean;
  onSeance: (jour: number) => void;
  onOffre: (jour: number) => void;
  onRepondre: (jour: number, tenue: boolean) => void;
  onHeure: () => void;
  onBibliotheque: () => void;
}> = ({ etat, plus, onSeance, onOffre, onRepondre, onHeure, onBibliotheque }) => {
  const [maintenant, setMaintenant] = useState(() => new Date());
  const [notee, setNotee] = useState(false);
  /** Reminders were refused, or turned off elsewhere: the hour chosen says nothing any more. */
  const [muet, setMuet] = useState(false);
  // Left open overnight: a new day, a new session.
  useEffect(() => {
    const revenir = () => {
      if (document.hidden) return;
      setMaintenant(new Date());
      void etatRappel().then((r) => setMuet(r === 'a_proposer' || r === 'bloquees'));
    };
    revenir();
    document.addEventListener('visibilitychange', revenir);
    return () => document.removeEventListener('visibilitychange', revenir);
  }, []);
  useRetour(onBibliotheque);
  const ici = jourIci(maintenant);
  const faits = nbFaits(etat);
  const suivante = prochaine(etat);
  const s = suivante ? seance(suivante) : undefined;
  const duJour = faiteLe(etat, ici);
  const demandee = actionADemander(etat, maintenant);
  const deSuite = serie(etat, ici);
  const ouverte = (jour: number) => plus || jour === SEANCE_OFFERTE;
  const ouvrir = (jour: number) => (ouverte(jour) ? onSeance(jour) : onOffre(jour));
  const fin = etat.essai ? new Date(etat.essai.fin) : null;
  const enEssai = !!fin && fin > maintenant;
  const tard = !!fin && tropTardPourArreter(fin, maintenant, etat.essai?.chez);
  const finMontree = enEssai && maintenant >= debutDeLaFin(fin);
  // Noted for the day.
  useEffect(() => {
    if (finMontree) noterFinDite();
  }, [finMontree, ici]);
  const heure = muet ? null : etat.heure;
  const reprise = !!s && etat.reprise?.jour === s.jour;

  return (
    <Cadre>
      <header className='flex items-center justify-between gap-3'>
        <p className='text-[15px] font-semibold text-[#f3ecdd]/80'>
          {faits} {faits > 1 ? 'séances' : 'séance'} sur {NB_SEANCES}
        </p>
        <button
          type='button'
          onClick={onBibliotheque}
          className='-me-2 flex min-h-12 items-center gap-2 rounded-full px-2 text-[15px] font-semibold text-[#f3ecdd]/80 active:bg-white/10'
        >
          <LuBookOpen aria-hidden className='h-5 w-5' />
          Ma bibliothèque
        </button>
      </header>

      <div className='mt-3 flex items-center gap-4'>
        <Couverture className='w-16 shrink-0 rounded-[4px_9px_9px_4px] shadow-[0_14px_28px_-10px_rgba(0,0,0,0.7)]' />
        <div>
          <h1 className='font-display text-balance text-[1.7rem] font-extrabold leading-[1.1] tracking-[-0.02em]'>
            {MOIS.titre}
          </h1>
          {deSuite > 1 && (
            <p className='mt-1.5 text-[15px] font-semibold text-[#e8c06a]'>
              {deSuite} jours de suite
            </p>
          )}
        </div>
      </div>

      {etat.essai && finMontree && <FinEssai essai={etat.essai} tard={tard} />}

      {!demandee && notee && (
        <p className='mt-5 flex items-center gap-2.5 px-1 text-[15px] font-semibold'>
          <LuCheck aria-hidden className='h-5 w-5 text-[#e8c06a]' strokeWidth={3} />
          C’est noté.
        </p>
      )}

      {demandee && (
        <Carte className='mt-5'>
          <h2 className='text-lg font-bold leading-snug'>C’est fait ?</h2>
          <p className='mt-1.5 text-[15px] leading-relaxed text-[#f3ecdd]/85'>
            {seance(demandee)!.action}
          </p>
          <div className='mt-4 flex gap-3'>
            <button
              type='button'
              onClick={() => {
                setNotee(true);
                onRepondre(demandee, true);
              }}
              className='min-h-12 flex-1 rounded-full bg-[#e8c06a] text-[15px] font-bold text-[#101728]'
            >
              Oui, c’est fait
            </button>
            <button
              type='button'
              onClick={() => onRepondre(demandee, false)}
              className='min-h-12 flex-1 rounded-full text-[15px] font-semibold shadow-[inset_0_0_0_1.5px_rgba(243,236,221,0.28)]'
            >
              Pas cette fois
            </button>
          </div>
        </Carte>
      )}

      {duJour && demandee !== duJour && (
        <Carte className='mt-5'>
          <h2 className='flex items-center gap-2.5 text-lg font-bold leading-snug'>
            <LuCheck aria-hidden className='h-5 w-5 text-[#e8c06a]' strokeWidth={3} />
            Séance {duJour} écoutée aujourd’hui
          </h2>
          {!(duJour in etat.actions) && (
            <p className='mt-1.5 text-[15px] leading-relaxed text-[#f3ecdd]/85'>
              À faire aujourd’hui : {seance(duJour)!.action}
            </p>
          )}
        </Carte>
      )}

      {s && (
        <Carte
          className={clsx(
            'mt-5',
            !duJour && '!bg-[#e8c06a]/[0.1] !shadow-[inset_0_0_0_1.5px_rgba(232,192,106,0.5)]',
          )}
        >
          <p className='text-[15px] font-semibold text-[#e8c06a]'>
            {duJour ? 'Demain, ou tout de suite' : 'Aujourd’hui'}
          </p>
          <h2 className='font-display mt-1 text-balance text-[1.45rem] font-bold leading-[1.18] tracking-[-0.01em]'>
            Séance {s.jour} : {s.titre}
          </h2>
          <p className='mt-2 text-[15px] leading-relaxed text-[#f3ecdd]/85'>{s.accroche}</p>
          {duJour ? (
            <button
              type='button'
              onClick={() => ouvrir(s.jour)}
              className='mt-4 min-h-12 w-full rounded-full text-[15px] font-semibold text-[#f3d48d] shadow-[inset_0_0_0_1.5px_rgba(232,192,106,0.55)]'
            >
              {ouverte(s.jour) ? `Prendre de l’avance, ${s.minutes} minutes` : 'Ouvrir la suite'}
            </button>
          ) : (
            <BoutonOr
              onClick={() => ouvrir(s.jour)}
              className='mt-4 flex items-center justify-center gap-2.5'
            >
              {ouverte(s.jour) ? (
                <>
                  <LuPlay aria-hidden className='h-5 w-5' fill='currentColor' />
                  {reprise ? 'Reprendre' : `Écouter, ${s.minutes} minutes`}
                </>
              ) : (
                'Ouvrir la suite'
              )}
            </BoutonOr>
          )}
        </Carte>
      )}

      {plus && (
        <button
          type='button'
          onClick={onHeure}
          className='mt-3 flex min-h-12 items-center gap-3 px-1 text-left text-[15px] text-[#f3ecdd]/80'
        >
          <LuBell aria-hidden className='h-5 w-5 shrink-0 text-[#e8c06a]' />
          <span className='flex-1'>
            {heure ? `Rappel chaque jour à ${heureEnMots(heure)}` : 'Aucun rappel pour vos séances'}
          </span>
          <span className='font-semibold text-[#f3d48d]'>
            {heure ? 'Changer' : 'Choisir une heure'}
          </span>
        </button>
      )}

      <ol className='mt-5 flex flex-col'>
        {MOIS.seances.map((x) => {
          const faite = !!etat.faits[x.jour];
          return (
            <li key={x.jour} className='border-t border-[#f3ecdd]/10 first:border-t-0'>
              <button
                type='button'
                onClick={() => ouvrir(x.jour)}
                className='flex min-h-16 w-full items-center gap-4 py-2.5 text-left active:opacity-70'
              >
                <span
                  aria-hidden
                  className={clsx(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[15px] font-bold tabular-nums',
                    faite
                      ? 'bg-[#e8c06a] text-[#101728]'
                      : 'text-[#f3ecdd]/85 shadow-[inset_0_0_0_1.5px_rgba(243,236,221,0.25)]',
                  )}
                >
                  {faite ? <LuCheck className='h-5 w-5' strokeWidth={3.2} /> : x.jour}
                </span>
                <span className='min-w-0 flex-1'>
                  <span className='block text-[16px] font-semibold leading-snug'>{x.titre}</span>
                  <span className='mt-0.5 block text-[13px] text-[#f3ecdd]/70'>
                    {faite ? `Séance ${x.jour}, terminée` : `${x.minutes} minutes`}
                  </span>
                </span>
                {!ouverte(x.jour) && (
                  <LuLock aria-label='À ouvrir' className='h-4 w-4 shrink-0 text-[#f3ecdd]/55' />
                )}
              </button>
            </li>
          );
        })}
      </ol>

      {plus && (
        <p className='mt-6 text-[13px] leading-relaxed text-[#f3ecdd]/70'>
          {fin &&
            enEssai &&
            (etat.essai!.arrete
              ? `Votre essai est arrêté${tard ? '' : ' : vous ne paierez rien'}. Vos séances restent ouvertes jusqu’au ${jourEnMots(fin)}. `
              : `Essai gratuit jusqu’au ${jourEnMots(fin)}, puis ${etat.essai!.prix || 'votre abonnement commence'} si vous ne l’arrêtez pas. `)}
          <button
            type='button'
            onClick={() => void gererAbonnement()}
            className='underline underline-offset-4'
          >
            Gérer mon abonnement
          </button>
        </p>
      )}
    </Cadre>
  );
};

/** The thirty sessions heard. */
export const LivreFini: React.FC<{
  etat: EtatMois;
  onProgramme: () => void;
  onBibliotheque: () => void;
}> = ({ etat, onProgramme, onBibliotheque }) => {
  useRetour(onProgramme);
  const tenues = Object.values(etat.actions).filter(Boolean).length;
  return (
    <Cadre pied={<BoutonOr onClick={onBibliotheque}>Choisir mon prochain livre</BoutonOr>}>
      <div className='flex flex-1 flex-col items-center justify-center py-10 text-center'>
        <Couverture className='w-36 rounded-[5px_14px_14px_5px] shadow-[0_30px_60px_-16px_rgba(0,0,0,0.75),0_0_90px_-4px_rgba(232,192,106,0.45)]' />
        <h1 className='font-display mt-9 text-balance text-[2.1rem] font-extrabold leading-[1.08] tracking-[-0.025em]'>
          Vous avez lu un livre entier.
        </h1>
        <p className='mt-4 text-[17px] leading-relaxed text-[#f3ecdd]/85'>
          {NB_SEANCES} séances de <em>{MOIS.titre}</em>
          {tenues > 1 && `, et ${tenues} actions tenues`}.
        </p>
        <p className='mt-4 text-[17px] leading-relaxed text-[#f3ecdd]/85'>
          Votre prochain mois arrive avec une mise à jour :{' '}
          <em>Le jeu de la vie et comment le jouer</em>, de Florence Scovel Shinn.
        </p>
      </div>
    </Cadre>
  );
};
