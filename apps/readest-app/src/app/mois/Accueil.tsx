import { LuArrowRight, LuBookOpen } from 'react-icons/lu';
import { MOIS, NB_SEANCES, SEANCE_OFFERTE, seance } from '@/libs/ouiread/mois/mois';
import type { Motif } from '@/libs/ouiread/mois/progression';
import { BoutonDiscret, BoutonOr, Cadre, Retour } from './pieces';

// The first opening: one question, then the month that answers it. While a month of
// Plus can be won, the reading challenge above it: those who come for it find it there.

const REPONSES: ReadonlyArray<{ motif: Motif; texte: string }> = [
  { motif: 'temps', texte: 'Je n’ai pas le temps' },
  { motif: 'concentration', texte: 'Je n’arrive pas à me concentrer' },
  { motif: 'finir', texte: 'Je commence des livres sans les finir' },
];

export const Question: React.FC<{
  connecte: boolean;
  onReponse: (motif: Motif) => void;
  onMesLivres: () => void;
  onCompte: () => void;
  /** Signing up for the challenge, while there is one to sign up for. */
  onDefi?: () => void;
}> = ({ connecte, onReponse, onMesLivres, onCompte, onDefi }) => (
  <Cadre
    pied={
      connecte ? undefined : (
        <BoutonDiscret onClick={onCompte}>
          Déjà inscrit ?{' '}
          <span className='font-bold text-[#f3d48d] underline underline-offset-4'>
            Se connecter
          </span>
        </BoutonDiscret>
      )
    }
  >
    <div className='flex items-center gap-2.5 pt-2'>
      <img src='/icon.png?v=3' alt='' width={34} height={34} className='rounded-[10px]' />
      <span className='font-display text-lg font-extrabold tracking-tight'>Lis et Lead</span>
    </div>
    {onDefi && (
      <button
        type='button'
        onClick={onDefi}
        className='mt-5 flex items-center gap-4 rounded-[1.35rem] bg-[#e8c06a]/[0.13] py-2.5 pe-4 ps-4 text-left ring-1 ring-[#e8c06a]/70 transition active:scale-[0.985] [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:py-2'
      >
        <img
          src='/images/appli/cadeau.webp'
          alt=''
          width={292}
          height={594}
          className='h-[5.25rem] w-auto shrink-0 drop-shadow-[0_0_6px_rgba(174,191,230,0.6)] [@media(max-height:700px)]:h-[4.25rem]'
        />
        <span className='min-w-0 flex-1'>
          <span className='font-display block text-balance text-[17px] font-bold leading-[1.15]'>
            Gagnez 1 mois de Lis et Lead Plus
          </span>
          <span className='mt-1.5 flex items-center gap-1.5 text-[15px] font-bold text-[#f3d48d]'>
            Je m’inscris au défi lecture
            <LuArrowRight aria-hidden className='h-4 w-4 shrink-0' />
          </span>
        </span>
      </button>
    )}
    <div className='flex flex-1 flex-col justify-center py-8 [@media(max-height:700px)]:py-4'>
      <h1 className='font-display text-balance text-[2.35rem] font-extrabold leading-[1.06] tracking-[-0.025em] [@media(max-height:700px)]:text-[2.1rem]'>
        Qu’est-ce qui vous empêche de lire ?
      </h1>
      <div className='mt-9 flex flex-col gap-3 [@media(max-height:700px)]:mt-5'>
        {REPONSES.map(({ motif, texte }) => (
          <button
            key={motif}
            type='button'
            onClick={() => onReponse(motif)}
            className='flex min-h-[4.25rem] [@media(max-height:700px)]:min-h-[3.75rem] items-center justify-between gap-4 rounded-[1.35rem] bg-white/[0.08] px-5 text-left text-[17px] font-semibold leading-snug shadow-[inset_0_0_0_1px_rgba(243,236,221,0.09)] transition active:scale-[0.985] active:bg-white/[0.14]'
          >
            {texte}
            <LuArrowRight aria-hidden className='h-5 w-5 shrink-0 text-[#e8c06a]' />
          </button>
        ))}
      </div>
      <button
        type='button'
        onClick={onMesLivres}
        className='mt-6 flex min-h-12 items-center gap-3 px-1 text-left text-[15px] font-medium [@media(max-height:700px)]:mt-3 text-[#f3ecdd]/75 active:text-[#f3ecdd]'
      >
        <LuBookOpen aria-hidden className='h-5 w-5 shrink-0' />
        J’ai déjà mes livres, je veux les écouter
      </button>
    </div>
  </Cadre>
);

const PROMESSES: Record<Motif, { titre: string; texte: string }> = {
  temps: {
    titre: 'Moins de dix minutes par jour suffisent.',
    texte: 'Un livre entier en un mois, lu à voix haute pendant que vous marchez ou conduisez.',
  },
  concentration: {
    titre: 'Commencez par le livre qui l’enseigne.',
    texte: 'Lu à voix haute, par petites séances : vous écoutez, et vous vous exercez.',
  },
  finir: {
    titre: 'Cette fois, vous irez au bout.',
    texte: 'Un livre entier en un mois, par petites séances : la voix lit, vous suivez.',
  },
};

export const Couverture: React.FC<{ className?: string }> = ({ className }) => (
  <img
    src={`/mois/${MOIS.id}/couverture.jpg`}
    alt={`Couverture : ${MOIS.titre}, ${MOIS.auteur}`}
    width={560}
    height={896}
    className={className}
  />
);

export const Promesse: React.FC<{
  motif: Motif;
  onCommencer: () => void;
  onRetour: () => void;
  onPasser: () => void;
}> = ({ motif, onCommencer, onRetour, onPasser }) => {
  const { titre, texte } = PROMESSES[motif];
  const premiere = seance(SEANCE_OFFERTE)!;
  return (
    <Cadre
      pied={
        <>
          <BoutonOr onClick={onCommencer}>Écouter la première séance</BoutonOr>
          <p className='mt-3 text-center text-sm text-[#f3ecdd]/75'>
            {premiere.minutes} minutes, gratuites, sans inscription.
          </p>
          <BoutonDiscret onClick={onPasser} className='mt-1'>
            Aller à ma bibliothèque
          </BoutonDiscret>
        </>
      }
    >
      <Retour onClick={onRetour} />
      <div className='flex flex-1 flex-col justify-center pb-4 pt-1 [@media(max-height:700px)]:pb-0'>
        <h1 className='font-display text-balance text-[2.1rem] font-extrabold leading-[1.08] tracking-[-0.025em] [@media(max-height:700px)]:text-[1.8rem]'>
          {titre}
        </h1>
        <p className='mt-3 text-[17px] leading-relaxed text-[#f3ecdd]/85 [@media(max-height:700px)]:mt-2 [@media(max-height:700px)]:text-[16px]'>
          {texte}
        </p>
        <div className='mt-8 flex items-center gap-5 [@media(max-height:700px)]:mt-5'>
          <Couverture className='w-[7.75rem] shrink-0 [@media(max-height:700px)]:w-24 rounded-[5px_14px_14px_5px] shadow-[0_26px_50px_-16px_rgba(0,0,0,0.75),0_0_70px_-8px_rgba(232,192,106,0.28)]' />
          <div>
            <p className='font-display text-xl font-bold leading-tight'>{MOIS.titre}</p>
            <p className='mt-1 text-[15px] leading-snug text-[#f3ecdd]/75'>
              {MOIS.auteur}, un classique du développement personnel
            </p>
            <ul className='mt-4 flex flex-col gap-2 text-[15px] leading-snug [@media(max-height:700px)]:mt-3 [@media(max-height:700px)]:gap-1.5'>
              <li>{NB_SEANCES} séances, une par jour</li>
              <li>Chaque jour, une chose simple à faire</li>
              <li>Téléphone en poche, la voix continue</li>
            </ul>
          </div>
        </div>
      </div>
    </Cadre>
  );
};
