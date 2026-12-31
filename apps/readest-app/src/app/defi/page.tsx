import type { Metadata } from 'next';
import BandeHaut from '@/components/BandeHaut';
import {
  aujourdhui,
  BONUS_JOUR,
  BONUS_LIVRE,
  GAGNANTS,
  JOURS_POUR_GAGNER,
  LIVRES_DE_KEVIN,
  mancheDu,
  MINUTES_MAX_PAR_JOUR,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import ClassementDefi from './ClassementDefi';
import MancheDuJour from './MancheDuJour';
import FinDuDefi from './FinDuDefi';

// lisetlead.com/defi: the reading challenge (owner's ask, 28 Nov 2026: « mettre
// vraiment bien en place le côté gamification, développement personnel… ça va
// donner une raison de télécharger mon application »). Drawn on the server
// (components/Providers.tsx, PAGES_DE_TEXTE); the leaderboard loads in the page.

// Built in advance (the phone app has no server): the round of the day is
// worked out in the page itself (MancheDuJour).

const TITRE = 'Le défi lecture Lis et Lead — lisez, écoutez, gagnez un livre';
const DESCRIPTION =
  'Chaque minute de lecture ou d’écoute dans Lis et Lead vous rapporte des points. ' +
  `Chaque mois, les ${GAGNANTS} premiers qui ont lu au moins ${JOURS_POUR_GAGNER} jours gagnent un livre conseillé par Kevin Trudeau. Gratuit, sans obligation d’achat.`;

export const metadata: Metadata = {
  title: { absolute: TITRE },
  description: DESCRIPTION,
  alternates: { canonical: '/defi' },
  openGraph: {
    type: 'website',
    url: '/defi',
    title: TITRE,
    description: DESCRIPTION,
    locale: 'fr_FR',
    siteName: 'Lis et Lead',
    images: [{ url: '/og-ouiread.png', width: 1200, height: 630, alt: 'Lis et Lead' }],
  },
};

export default function DefiPage() {
  const manche = mancheDu(aujourdhui());
  const points: Array<[string, string, string]> = [
    ['1 point', 'par minute', `de lecture ou d’écoute, jusqu’à ${MINUTES_MAX_PAR_JOUR} par jour.`],
    [`+${BONUS_JOUR}`, 'chaque jour', `où vous lisez au moins ${SEUIL_JOUR} minutes.`],
    [
      `+${BONUS_LIVRE}`,
      'par livre terminé',
      'jusqu’à la dernière page, ou la dernière phrase écoutée.',
    ],
  ];

  return (
    // `relative` : cette page défile dans son propre cadre. Sans lui, les textes réservés aux lecteurs
    // d'écran (sr-only, donc en position absolue) sortent du cadre et allongent le document : arrivé
    // en bas, on pouvait encore glisser, sur du blanc.
    <main className='relative h-screen overflow-y-auto bg-[#faf6ee] text-[#101728] antialiased'>
      <BandeHaut />
      <div className='bg-[#101728] text-[#f3ecdd]'>
        <header className='mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-8 sm:py-4'>
          <a href='/' className='flex items-center gap-2 text-lg font-bold tracking-tight'>
            <img src='/icon.png?v=3' alt='' width={28} height={28} className='rounded-lg' />
            Lis et Lead
          </a>
          <a
            href='/library'
            className='rounded-full px-4 py-2 text-sm font-semibold text-[#f3ecdd]/85 ring-1 ring-white/20 hover:bg-white/10'
          >
            Ouvrir la liseuse
          </a>
        </header>
      </div>

      {/* The leaderboard first (28 Dec 2026): on a phone it began under the fold. */}
      <ClassementDefi>
        <FinDuDefi />
        <p className='text-[13px] font-semibold text-[#e8c06a]'>
          <MancheDuJour initiale={manche} />
        </p>
        <h1 className='mt-1.5 max-w-3xl text-balance font-display text-[1.55rem] font-bold leading-[1.15] sm:text-4xl'>
          Lisez, écoutez, et gagnez un livre conseillé par Kevin Trudeau.
        </h1>
      </ClassementDefi>

      <section className='mx-auto max-w-5xl px-4 pb-12 pt-12 sm:px-8'>
        <h2 className='font-display text-2xl font-bold'>Comment gagner des points</h2>
        <p className='mt-3 max-w-3xl text-[15px] leading-relaxed text-[#101728]/75'>
          Chaque minute passée dans un livre vous rapporte des points. À la fin du mois, les{' '}
          {GAGNANTS} premiers du classement reçoivent le livre de leur choix dans la liste de
          lecture de Kevin Trudeau. Une condition : avoir lu au moins {SEUIL_JOUR} minutes pendant
          au moins {JOURS_POUR_GAGNER} jours du mois. Gratuit, pour tous les lecteurs.
        </p>
        <ul className='mt-5 grid gap-3 sm:grid-cols-3 sm:gap-4'>
          {points.map(([n, quand, detail]) => (
            <li
              key={quand}
              className='grid grid-cols-[5.5rem_1fr] items-center gap-x-4 rounded-3xl bg-white p-5 ring-1 ring-[#101728]/[0.07] sm:block'
            >
              <p className='font-display whitespace-nowrap text-2xl font-bold text-[#b8862b] sm:text-3xl'>
                {n}
              </p>
              <div>
                <p className='font-semibold sm:mt-1'>{quand}</p>
                <p className='mt-0.5 text-[15px] leading-snug text-[#101728]/70'>{detail}</p>
              </div>
            </li>
          ))}
        </ul>
        <p className='mt-5 max-w-3xl text-[15px] leading-relaxed text-[#101728]/75'>
          Lire et écouter comptent pareil, avec la voix gratuite comme avec les voix Plus, dans
          l’appli comme sur lisetlead.com. Vos points comptent quand le livre est vraiment lu : des
          pages qui tournent, ou la voix qui lit.
        </p>
      </section>

      <section className='mx-auto max-w-5xl px-4 pb-14 sm:px-8'>
        <h2 className='font-display text-2xl font-bold'>Ce que vous pouvez gagner</h2>
        <p className='mt-3 max-w-3xl text-[15px] leading-relaxed text-[#101728]/75'>
          Les {GAGNANTS} premiers qui ont lu au moins {JOURS_POUR_GAGNER} jours choisissent un livre
          de la liste de lecture que Kevin Trudeau conseille dans Your Wish Is Your Command, dans
          son édition française quand elle existe, offert en e-book, à lire dans Lis et Lead.
          Quelques titres de la liste :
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

      <footer className='mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-[#101728]/60 sm:flex-row sm:justify-between sm:px-8'>
        <p>
          © 2026 Lis et Lead ·{' '}
          <a href='mailto:contact@lisetlead.com' className='underline'>
            contact@lisetlead.com
          </a>
        </p>
        <nav className='flex flex-wrap gap-x-5 gap-y-2'>
          <a href='/bibliotheque' className='underline'>
            La bibliothèque
          </a>
          <a href='/defi/reglement' className='underline'>
            Règlement du défi
          </a>
          <a href='/mentions-legales' className='underline'>
            Mentions légales
          </a>
        </nav>
      </footer>
    </main>
  );
}
