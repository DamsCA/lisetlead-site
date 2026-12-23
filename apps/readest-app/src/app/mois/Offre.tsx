import clsx from 'clsx';
import { useId, useState } from 'react';
import { LuCheck } from 'react-icons/lu';
import { NB_SEANCES, seance } from '@/libs/ouiread/mois/mois';
import { JOURS_AVANT_FIN, jourEnMots } from '@/libs/ouiread/mois/rappels';
import {
  AVANT_LA_FIN,
  type FormulePlus,
  type FormulesPlus,
  NOM_BOUTIQUE,
} from '@/libs/payment/iap/boutiqueAppli';
import { formatPrix } from '@/utils/prix';
import { openExternalUrl } from '@/utils/open';
import { BoutonDiscret, BoutonOr, Cadre, Retour, useRetour } from './pieces';

// Plus, offered once the first session has been heard. Everything the store will
// do is written here with its dates; « Continuer gratuitement » is always in sight.
// Apple refuses a trial shown more clearly than the price (3.1.2(c), refusals of
// August 2026): the price billed is the largest amount here, the button says it
// too, and no title or button says « gratuit ».

export type Choix = 'an' | 'mois';

const dans = (jours: number) => {
  const d = new Date();
  d.setDate(d.getDate() + jours);
  return jourEnMots(d);
};

export const prixEnMots = (choix: Choix, f: FormulePlus) =>
  `${formatPrix(f.prix, f.devise)} par ${choix}`;

const Etape: React.FC<{ quand: string; dernier?: boolean; children: React.ReactNode }> = ({
  quand,
  dernier,
  children,
}) => (
  <li className='relative flex gap-4 pb-3.5 last:pb-0'>
    {!dernier && (
      <span aria-hidden className='absolute bottom-0 left-[9px] top-5 w-0.5 bg-[#e8c06a]/35' />
    )}
    <span
      aria-hidden
      className={clsx(
        'relative mt-0.5 h-5 w-5 shrink-0 rounded-full border-[5px] border-[#e8c06a]',
        dernier ? 'bg-[#e8c06a]' : 'bg-[#131c36]',
      )}
    />
    <div>
      <p className='font-bold leading-snug'>{quand}</p>
      <p className='mt-0.5 text-[15px] leading-snug text-[#f3ecdd]/80'>{children}</p>
    </div>
  </li>
);

const Compris: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <li className='flex gap-3 leading-snug'>
    <LuCheck aria-hidden className='mt-0.5 h-5 w-5 shrink-0 text-[#e8c06a]' strokeWidth={2.6} />
    <span>{children}</span>
  </li>
);

const Carte: React.FC<{
  nom: string;
  groupe: string;
  coche: boolean;
  onChoix: () => void;
  titre: string;
  prix: string;
  detail: string;
}> = ({ nom, groupe, coche, onChoix, titre, prix, detail }) => (
  <label
    className={clsx(
      'relative flex cursor-pointer flex-col rounded-[1.35rem] px-4 py-3.5 transition',
      'focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#e8c06a]',
      coche
        ? 'bg-[#e8c06a]/[0.13] shadow-[inset_0_0_0_2px_#e8c06a]'
        : 'bg-white/[0.06] shadow-[inset_0_0_0_1px_rgba(243,236,221,0.12)]',
    )}
  >
    <input
      type='radio'
      name={groupe}
      value={nom}
      checked={coche}
      onChange={onChoix}
      className='sr-only'
    />
    <span
      aria-hidden
      className={clsx(
        'absolute end-3 top-3 flex h-5 w-5 items-center justify-center rounded-full',
        coche ? 'bg-[#e8c06a] text-[#101728]' : 'shadow-[inset_0_0_0_2px_rgba(243,236,221,0.35)]',
      )}
    >
      {coche && <LuCheck className='h-3.5 w-3.5' strokeWidth={3.4} />}
    </span>
    <span className='text-[15px] font-semibold leading-tight text-[#f3ecdd]/85'>{titre}</span>
    <span className='mt-2 whitespace-nowrap text-[clamp(1.25rem,6.6vw,1.65rem)] font-extrabold leading-none tabular-nums'>
      {prix}
    </span>
    <span className='mt-2 text-[13px] leading-tight text-[#f3ecdd]/75'>{detail}</span>
  </label>
);

export const Offre: React.FC<{
  jour: number;
  /** null while the store answers, « panne » when it does not. */
  formules: FormulesPlus | 'panne' | null;
  /** The store's window is open, or our check is running. */
  enCours: boolean;
  onAcheter: (choix: Choix, formule: FormulePlus) => void;
  onRestaurer: () => void;
  onReessayer: () => void;
  onGratuit: () => void;
  /** Opened from the programme: the way back leads there. */
  onRetour?: () => void;
}> = ({ jour, formules, enCours, onAcheter, onRestaurer, onReessayer, onGratuit, onRetour }) => {
  const groupe = useId();
  const [voulu, setVoulu] = useState<Choix>('an');
  useRetour(enCours ? () => {} : (onRetour ?? onGratuit));

  const pretes = formules && formules !== 'panne' ? formules : null;
  const choix: Choix = pretes?.[voulu] ? voulu : voulu === 'an' ? 'mois' : 'an';
  const formule = pretes?.[choix] ?? null;
  const panne = formules === 'panne' || (!!pretes && !formule);
  const jours = formule?.essaiJours ?? 0;
  const s = seance(jour);

  return (
    <Cadre
      pied={
        <>
          <div className='mb-3.5'>
            {panne ? (
              <p className='rounded-2xl bg-white/[0.08] p-4 text-[15px] leading-relaxed'>
                {NOM_BOUTIQUE.replace(/^l/, 'L')} ne répond pas pour l’instant. Vérifiez votre
                connexion, puis réessayez.
              </p>
            ) : pretes ? (
              <fieldset
                className={clsx('grid gap-3', pretes.an && pretes.mois && 'grid-cols-2')}
                disabled={enCours}
              >
                <legend className='sr-only'>Votre abonnement</legend>
                {pretes.an && (
                  <Carte
                    nom='an'
                    groupe={groupe}
                    coche={choix === 'an'}
                    onChoix={() => setVoulu('an')}
                    titre='Un an'
                    prix={formatPrix(pretes.an.prix, pretes.an.devise)}
                    detail={`soit ${formatPrix(Math.round(pretes.an.prix / 12), pretes.an.devise)} par mois`}
                  />
                )}
                {pretes.mois && (
                  <Carte
                    nom='mois'
                    groupe={groupe}
                    coche={choix === 'mois'}
                    onChoix={() => setVoulu('mois')}
                    titre='Un mois'
                    prix={formatPrix(pretes.mois.prix, pretes.mois.devise)}
                    detail='sans engagement'
                  />
                )}
              </fieldset>
            ) : (
              <div aria-hidden className='grid animate-pulse grid-cols-2 gap-3'>
                <span className='h-[5.9rem] rounded-[1.35rem] bg-white/[0.07]' />
                <span className='h-[5.9rem] rounded-[1.35rem] bg-white/[0.07]' />
              </div>
            )}
          </div>
          {panne ? (
            <BoutonOr onClick={onReessayer}>Réessayer</BoutonOr>
          ) : (
            <BoutonOr
              disabled={!formule || enCours}
              onClick={() => formule && onAcheter(choix, formule)}
            >
              {enCours
                ? 'Un instant…'
                : jours && formule
                  ? `Essayer ${jours} jours, puis ${formatPrix(formule.prix, formule.devise)}`
                  : `Ouvrir les ${NB_SEANCES} séances`}
            </BoutonOr>
          )}
          {formule && (
            <p className='mt-2.5 text-pretty text-center text-[13px] leading-snug text-[#f3ecdd]/75'>
              Lis et Lead Plus : {jours > 0 && `gratuit jusqu’au ${dans(jours)}, puis `}
              {prixEnMots(choix, formule)}, jusqu’à ce que vous l’arrêtiez dans {NOM_BOUTIQUE}.
            </p>
          )}
          <BoutonDiscret onClick={onGratuit} disabled={enCours} className='mt-1'>
            Continuer gratuitement
          </BoutonDiscret>
        </>
      }
    >
      {onRetour ? <Retour onClick={onRetour} /> : <div className='h-4' />}
      <h1 className='font-display text-pretty text-[1.6rem] font-extrabold leading-[1.14] tracking-[-0.025em]'>
        Ouvrez les {NB_SEANCES} séances.
      </h1>
      {s && (
        // On a short phone, what the store will do and when comes first.
        <p className='mt-2.5 text-pretty text-[16px] leading-normal text-[#f3ecdd]/85 [@media(max-height:700px)]:hidden'>
          Séance {jour} : {s.titre}.
        </p>
      )}

      {jours ? (
        <ol className='mt-5'>
          <Etape quand='Aujourd’hui'>
            Séances, bibliothèque, traduction : tout s’ouvre. Vous ne payez rien.
          </Etape>
          <Etape quand={`Le ${dans(jours - JOURS_AVANT_FIN)}`}>
            Un rappel vous prévient avant la fin.
          </Etape>
          <Etape quand={`Le ${dans(jours)}`} dernier>
            Votre abonnement commence, sauf si vous l’avez arrêté {AVANT_LA_FIN}.
          </Etape>
        </ol>
      ) : (
        <ul className='mt-5 flex flex-col gap-3'>
          <Compris>Un livre en un mois, lu à voix haute, moins de dix minutes par jour</Compris>
          <Compris>
            Ensuite, un deuxième livre guidé : <em>Le jeu de la vie et comment le jouer</em>
          </Compris>
          <Compris>Toute la bibliothèque, et vos livres en anglais traduits en français</Compris>
        </ul>
      )}

      <div className='mt-auto pt-2'>
        <div className='flex flex-wrap items-center justify-center gap-x-5 text-[13px] text-[#f3ecdd]/70'>
          <button type='button' onClick={onRestaurer} disabled={enCours} className='min-h-11'>
            Restaurer mes achats
          </button>
          <button
            type='button'
            onClick={() => openExternalUrl('https://lisetlead.com/cgv')}
            className='min-h-11'
          >
            Conditions
          </button>
          <button
            type='button'
            onClick={() => openExternalUrl('https://lisetlead.com/confidentialite')}
            className='min-h-11'
          >
            Confidentialité
          </button>
        </div>
      </div>
    </Cadre>
  );
};
