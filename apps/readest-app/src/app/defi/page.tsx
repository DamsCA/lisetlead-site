import type { Metadata } from 'next';
import BandeHaut from '@/components/BandeHaut';
import {
  aujourdhui,
  BONUS_JOUR,
  BONUS_LIVRE,
  GAGNANTS,
  LIVRES_DE_KEVIN,
  mancheDu,
  MINUTES_MAX_PAR_JOUR,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import ClassementDefi from './ClassementDefi';
import MancheDuJour from './MancheDuJour';

// lisetlead.com/defi: the reading challenge (owner's ask, 28 Nov 2026: « mettre
// vraiment bien en place le côté gamification, développement personnel… ça va
// donner une raison de télécharger mon application »). Drawn on the server
// (components/Providers.tsx, PAGES_DE_TEXTE); the leaderboard loads in the page.

// Built in advance (the phone app has no server): the round of the day is
// worked out in the page itself (MancheDuJour).

const TITRE = 'Le défi lecture Lis et Lead — lisez, écoutez, gagnez un livre';
const DESCRIPTION =
  'Chaque minute de lecture ou d’écoute dans Lis et Lead vous rapporte des points. ' +
  `Chaque mois, les ${GAGNANTS} premiers gagnent un livre conseillé par Kevin Trudeau. Gratuit, sans obligation d’achat.`;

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
    <main className='h-screen overflow-y-auto bg-[#faf6ee] text-[#101728] antialiased'>
      <BandeHaut />
      <section className='bg-[radial-gradient(120%_80%_at_80%_0%,#1d273f_0%,#101728_55%,#0b1120_100%)] text-[#f3ecdd]'>
        <header className='mx-auto flex max-w-5xl items-center justify-between px-5 py-4 sm:px-8'>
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
        <div className='mx-auto max-w-5xl px-5 pb-14 pt-6 sm:px-8 md:pb-16 md:pt-10'>
          <p className='text-xs font-bold uppercase tracking-[0.16em] text-[#e8c06a]'>
            <MancheDuJour initiale={manche} />
          </p>
          <h1 className='mt-4 max-w-3xl font-serif text-[2.3rem] font-bold leading-[1.05] sm:text-6xl'>
            Lisez, écoutez, et gagnez un livre conseillé par Kevin Trudeau.
          </h1>
          <p className='mt-5 max-w-2xl text-lg leading-relaxed text-[#f3ecdd]/80'>
            Chaque minute passée dans un livre vous rapporte des points. À la fin du mois, les{' '}
            {GAGNANTS} premiers du classement reçoivent le livre de leur choix dans la liste de
            lecture de Kevin Trudeau. Gratuit, pour tous les lecteurs.
          </p>
        </div>
      </section>

      <section className='mx-auto max-w-5xl px-5 py-12 sm:px-8'>
        <ClassementDefi />
      </section>

      <section className='mx-auto max-w-5xl px-5 pb-12 sm:px-8'>
        <h2 className='font-serif text-2xl font-bold'>Comment gagner des points</h2>
        <ul className='mt-5 grid gap-4 sm:grid-cols-3'>
          {points.map(([n, quand, detail]) => (
            <li key={quand} className='rounded-3xl bg-white p-5 ring-1 ring-[#101728]/5'>
              <p className='font-serif text-3xl font-bold text-[#b8862b]'>{n}</p>
              <p className='mt-1 font-semibold'>{quand}</p>
              <p className='mt-1 text-[15px] leading-relaxed text-[#101728]/70'>{detail}</p>
            </li>
          ))}
        </ul>
        <p className='mt-5 max-w-3xl text-[15px] leading-relaxed text-[#101728]/75'>
          Lire et écouter comptent pareil, avec la voix gratuite comme avec les voix Plus, dans
          l’appli comme sur lisetlead.com. Vos points comptent quand le livre est vraiment lu : des
          pages qui tournent, ou la voix qui lit.
        </p>
      </section>

      <section className='mx-auto max-w-5xl px-5 pb-14 sm:px-8'>
        <h2 className='font-serif text-2xl font-bold'>Ce que vous pouvez gagner</h2>
        <p className='mt-3 max-w-3xl text-[15px] leading-relaxed text-[#101728]/75'>
          Les {GAGNANTS} premiers choisissent un livre de la liste de lecture que Kevin Trudeau
          conseille dans Your Wish Is Your Command, dans son édition française quand elle existe,
          offert en e-book, à lire dans Lis et Lead. Quelques titres de la liste :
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

      <footer className='mx-auto flex max-w-5xl flex-col gap-3 px-5 py-8 text-sm text-[#101728]/60 sm:flex-row sm:justify-between sm:px-8'>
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
