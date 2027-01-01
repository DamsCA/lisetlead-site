'use client';

import {
  BONUS_JOUR,
  BONUS_LIVRE,
  enDate,
  GAGNANTS,
  JOURS_POUR_GAGNER,
  jourDesMois,
  LIVRES_DE_KEVIN,
  mancheDu,
  MINUTES_MAX_PAR_JOUR,
  moisOffert,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import { useJour } from './useJour';

// What to do and what there is to win, under the leaderboard. The month of Plus is
// told while its round lasts.

const TEXTE = 'mt-3 max-w-3xl text-[15px] leading-relaxed text-[#101728]/75';
const CARTE =
  'grid grid-cols-[5.5rem_1fr] items-center gap-x-4 rounded-3xl bg-white p-5 ring-1 ring-[#101728]/[0.07] sm:block';
const CHIFFRE = 'font-display whitespace-nowrap text-2xl font-bold text-[#b8862b] sm:text-3xl';

const Cartes = ({ liste }: { liste: Array<[string, string, string]> }) => (
  <ul className='mt-5 grid gap-3 sm:grid-cols-3 sm:gap-4'>
    {liste.map(([chiffre, titre, detail]) => (
      <li key={titre} className={CARTE}>
        <p className={CHIFFRE}>{chiffre}</p>
        <div>
          <p className='font-semibold sm:mt-1'>{titre}</p>
          <p className='mt-0.5 text-[15px] leading-snug text-[#101728]/70'>{detail}</p>
        </div>
      </li>
    ))}
  </ul>
);

const POINTS: Array<[string, string, string]> = [
  ['1 point', 'par minute', `de lecture ou d’écoute, jusqu’à ${MINUTES_MAX_PAR_JOUR} par jour.`],
  [`+${BONUS_JOUR}`, 'chaque jour', `où vous lisez au moins ${SEUIL_JOUR} minutes.`],
  [
    `+${BONUS_LIVRE}`,
    'par livre terminé',
    'jusqu’à la dernière page, ou la dernière phrase écoutée.',
  ],
];

export default function CommentGagner({ initial }: { initial: string }) {
  const manche = mancheDu(useJour(initial));
  const mois = moisOffert(manche);
  return (
    <>
      {mois && (
        <section className='mx-auto max-w-5xl px-4 pt-12 sm:px-8'>
          <h2 className='font-display text-2xl font-bold'>Votre mois de Lis et Lead Plus</h2>
          <p className={TEXTE}>
            Plus, c’est toute la bibliothèque, la traduction IA et les voix premium. Un mois offert,
            sans carte bancaire et sans reconduction. Vous recevez votre mois le{' '}
            {enDate(jourDesMois(manche))}.
          </p>
          <Cartes
            liste={[
              ['0 €', 'pour s’inscrire', 'un compte Lis et Lead gratuit suffit.'],
              [
                `${SEUIL_JOUR} min`,
                'de lecture ou d’écoute par jour',
                'avec le livre de votre choix, dans l’appli ou sur lisetlead.com.',
              ],
              [
                `${JOURS_POUR_GAGNER} jours`,
                `du ${enDate(manche.debut).replace(/ .*/, '')} au ${enDate(manche.fin)}`,
                'les jours que vous voulez, même séparés.',
              ],
            ]}
          />
        </section>
      )}

      <section className='mx-auto max-w-5xl px-4 pb-12 pt-12 sm:px-8'>
        <h2 className='font-display text-2xl font-bold'>
          {mois ? 'Et un livre pour les premiers' : 'Comment gagner des points'}
        </h2>
        <p className={TEXTE}>
          Chaque minute passée dans un livre vous rapporte des points. À la fin du mois, les{' '}
          {GAGNANTS} premiers du classement qui ont lu au moins {SEUIL_JOUR} minutes pendant au
          moins {JOURS_POUR_GAGNER} jours reçoivent le livre de leur choix dans la liste de lecture
          de Kevin Trudeau. Gratuit, pour tous les lecteurs.
        </p>
        <Cartes liste={POINTS} />
        <p className='mt-5 max-w-3xl text-[15px] leading-relaxed text-[#101728]/75'>
          Lire et écouter comptent pareil, avec la voix gratuite comme avec les voix Plus, dans
          l’appli comme sur lisetlead.com. Vos points comptent quand le livre est vraiment lu : des
          pages qui tournent, ou la voix qui lit.
        </p>
      </section>

      <section className='mx-auto max-w-5xl px-4 pb-14 sm:px-8'>
        <h2 className='font-display text-2xl font-bold'>
          {mois ? 'Les livres à gagner' : 'Ce que vous pouvez gagner'}
        </h2>
        <p className={TEXTE}>
          Les {GAGNANTS} premiers du classement choisissent un livre de la liste de lecture que
          Kevin Trudeau conseille dans Your Wish Is Your Command, dans son édition française quand
          elle existe, offert en e-book, à lire dans Lis et Lead. Quelques titres de la liste :
        </p>
        <ul className='mt-4 grid gap-x-8 gap-y-2 text-[15px] sm:grid-cols-2'>
          {LIVRES_DE_KEVIN.map((l) => (
            <li key={l} className='flex gap-2'>
              <span className='text-[#b8862b]'>•</span>
              {l}
            </li>
          ))}
        </ul>
        <p className='mt-8 text-sm text-[#101728]/60'>
          Participation gratuite et sans obligation d’achat.{' '}
          <a href='/defi/reglement' className='font-semibold underline'>
            Lire le règlement
          </a>
          . Apple et Google ne sont ni organisateurs ni sponsors de ce défi.
        </p>
      </section>
    </>
  );
}
