import type { Metadata } from 'next';
import BandeHaut from '@/components/BandeHaut';
import {
  aujourdhui,
  enDate,
  GAGNANTS,
  JOURS_POUR_GAGNER,
  mancheDu,
  moisOffert,
  SEUIL_JOUR,
} from '@/libs/ouiread/defi';
import BarreDuDefi from './BarreDuDefi';
import ClassementDefi from './ClassementDefi';
import CommentGagner from './CommentGagner';
import FinDuDefi from './FinDuDefi';
import TitreDefi from './TitreDefi';

// lisetlead.com/defi: the reading challenge (owner's ask, 28 Nov 2026: « mettre
// vraiment bien en place le côté gamification, développement personnel… ça va
// donner une raison de télécharger mon application »). Drawn on the server
// (components/Providers.tsx, PAGES_DE_TEXTE); the leaderboard loads in the page.

// Built in advance (the phone app has no server): what depends on the day is worked
// out again in the page itself (useJour). What the networks show of the link is not.

const jour = aujourdhui();
const manche = mancheDu(jour);
const TITRE = moisOffert(manche)
  ? 'Défi lecture : gagnez 1 mois de Lis et Lead Plus'
  : 'Le défi lecture Lis et Lead — lisez, écoutez, gagnez un livre';
const DESCRIPTION = moisOffert(manche)
  ? `Lisez ou écoutez ${SEUIL_JOUR} minutes par jour, ${JOURS_POUR_GAGNER} jours du ${enDate(manche.debut).replace(/ .*/, '')} au ${enDate(manche.fin)}, et gagnez un mois de Lis et Lead Plus. Inscription gratuite, sans carte bancaire.`
  : 'Chaque minute de lecture ou d’écoute dans Lis et Lead vous rapporte des points. ' +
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
      <ClassementDefi initial={jour} resultats={<FinDuDefi />}>
        <TitreDefi initial={jour} />
      </ClassementDefi>

      <CommentGagner initial={jour} />

      <footer className='mx-auto flex max-w-5xl flex-col gap-3 px-4 py-8 text-sm text-[#101728]/60 sm:flex-row sm:justify-between sm:px-8'>
        <p>
          © {jour.slice(0, 4)} Lis et Lead ·{' '}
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
      <BarreDuDefi />
    </main>
  );
}
