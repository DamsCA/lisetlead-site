import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BandeHaut from '@/components/BandeHaut';
import { CATALOGUE, type LivreCatalogue } from '@/libs/ouiread/catalogue';
import {
  chapitresDe,
  descriptionDe,
  lectureDe,
  livreParId,
  questionsDe,
  suggestionsDe,
  titreDe,
} from '@/libs/ouiread/pageLivre';

// lisetlead.com/bibliotheque/<id>: one page per book of the library (owner's go,
// 5 Dec 2026: « Oui, crée-les »). Google had crawled the 28 « Lire ce livre »
// links of /bibliotheque (/library?livre=<id>) and kept none: they all open the
// same app page, with the home page's title and nothing about the book. Each
// book now has a page of its own, drawn on the server (components/Providers.tsx,
// estPageDeTexte) so search engines and AI assistants read it: title, author,
// original title, summary, chapters, reading time. No price (owner's rule of
// 26 Nov 2026). « Lire ce livre » still opens the reader's library with
// ?livre=<id>, as on /bibliotheque.

type Parametres = { params: Promise<{ livre: string }> };

const SITE = (process.env['NEXT_PUBLIC_API_BASE_URL'] || 'https://lisetlead.com').replace(
  /\/$/,
  '',
);

// No `dynamicParams = false` here. The site runs without an incremental cache
// (open-next.config.ts, disableIncrementalCache), and for a `fallback: false`
// page Next.js treats a cache miss as « not prerendered » and answers 404, even
// for an id listed below: the 28 pages went live as 404 on 5 Dec 2026. An
// unknown id still gets its 404 from notFound() in the page.
export function generateStaticParams() {
  return CATALOGUE.map((l) => ({ livre: l.id }));
}

export async function generateMetadata({ params }: Parametres): Promise<Metadata> {
  const l = livreParId((await params).livre);
  if (!l) return {};
  const titre = titreDe(l);
  const description = descriptionDe(l);
  return {
    title: { absolute: titre },
    description,
    alternates: { canonical: `/bibliotheque/${l.id}` },
    openGraph: {
      type: 'book',
      url: `/bibliotheque/${l.id}`,
      title: titre,
      description,
      locale: 'fr_FR',
      siteName: 'Lis et Lead',
      authors: [l.author],
      images: [{ url: l.cover, width: 300, height: 480, alt: `Couverture de ${l.title}` }],
    },
  };
}

const donneesDe = (l: LivreCatalogue, questions: Array<[string, string]>) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Book',
      '@id': `${SITE}/bibliotheque/${l.id}#livre`,
      name: l.title,
      ...(l.subtitle ? { alternativeHeadline: l.subtitle } : {}),
      author: { '@type': 'Person', name: l.author },
      inLanguage: 'fr',
      translator: { '@type': 'Organization', name: 'Lis et Lead' },
      image: `${SITE}${l.cover}`,
      url: `${SITE}/bibliotheque/${l.id}`,
      description: l.resume,
      translationOfWork: {
        '@type': 'Book',
        name: l.original,
        author: { '@type': 'Person', name: l.author },
        inLanguage: 'en',
        ...(l.year ? { datePublished: l.year } : {}),
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Lis et Lead', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'La bibliothèque', item: `${SITE}/bibliotheque` },
        { '@type': 'ListItem', position: 3, name: l.title, item: `${SITE}/bibliotheque/${l.id}` },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: questions.map(([q, r]) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: r },
      })),
    },
  ],
});

const Couvertures = ({ titre, livres }: { titre: string; livres: LivreCatalogue[] }) => (
  <section className='mx-auto max-w-5xl px-5 pb-12 sm:px-8'>
    <h2 className='font-serif text-2xl font-bold'>{titre}</h2>
    <ul className='mt-6 grid grid-cols-2 gap-5 sm:grid-cols-4'>
      {livres.map((s) => (
        <li key={s.id}>
          <a href={`/bibliotheque/${s.id}`} className='group block'>
            <img
              src={s.cover}
              alt={`Couverture de ${s.title}`}
              width={300}
              height={480}
              loading='lazy'
              className='aspect-[5/8] w-full rounded-xl object-cover shadow-md'
            />
            <p className='mt-2 font-serif font-bold leading-tight group-hover:underline'>
              {s.title}
            </p>
            <p className='text-sm text-[#101728]/60'>{s.author}</p>
          </a>
        </li>
      ))}
    </ul>
  </section>
);

export default async function LivrePage({ params }: Parametres) {
  const l = livreParId((await params).livre);
  if (!l) notFound();
  const chapitres = chapitresDe(l.id);
  const lecture = lectureDe(l.id);
  const questions = questionsDe(l);
  const { memeAuteur, autres } = suggestionsDe(l);

  return (
    <main className='h-screen overflow-y-auto bg-[#faf6ee] text-[#101728] antialiased'>
      <BandeHaut />
      <script
        type='application/ld+json'
        // Fixed text of our own (the catalogue), not user input.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(donneesDe(l, questions)) }}
      />

      <section className='bg-[radial-gradient(120%_80%_at_80%_0%,#1d273f_0%,#101728_55%,#0b1120_100%)] text-[#f3ecdd]'>
        <header className='mx-auto flex max-w-5xl items-center justify-between px-5 py-4 sm:px-8'>
          <a href='/' className='flex items-center gap-2 text-lg font-bold tracking-tight'>
            <img src='/icon.png?v=3' alt='' width={28} height={28} className='rounded-lg' />
            Lis et Lead
          </a>
          <a
            href='/bibliotheque'
            className='rounded-full px-4 py-2 text-sm font-semibold text-[#f3ecdd]/85 ring-1 ring-white/20 hover:bg-white/10'
          >
            La bibliothèque
          </a>
        </header>
        <div className='mx-auto max-w-5xl px-5 pb-12 pt-2 sm:px-8 md:pb-16'>
          <nav aria-label='Fil d’Ariane' className='text-sm text-[#f3ecdd]/60'>
            <a href='/bibliotheque' className='hover:underline'>
              La bibliothèque
            </a>
            <span aria-hidden='true'> › </span>
            <span>{l.title}</span>
          </nav>
          <div className='mt-6 flex flex-col gap-8 sm:flex-row sm:items-start'>
            <img
              src={l.cover}
              alt={`Couverture de ${l.title}`}
              width={300}
              height={480}
              className='aspect-[5/8] w-40 shrink-0 rounded-xl object-cover shadow-2xl sm:w-52'
            />
            <div className='min-w-0'>
              <p className='text-xs font-bold uppercase tracking-[0.16em] text-[#e8c06a]'>
                Inclus dans Lis et Lead Plus
              </p>
              <h1 className='mt-3 font-serif text-[2.1rem] font-bold leading-[1.08] sm:text-5xl'>
                {l.title}
              </h1>
              {l.subtitle && <p className='mt-2 text-lg text-[#f3ecdd]/80'>{l.subtitle}</p>}
              <p className='mt-3 text-[#f3ecdd]/75'>
                {l.author}
                {l.year ? ` · ${l.year}` : ''}
              </p>
              <p className='mt-1 text-sm text-[#f3ecdd]/60'>
                Titre original : <i lang='en'>{l.original}</i>
              </p>
              {l.kevin && (
                <p className='mt-3 w-max rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#f3d48d]'>
                  Conseillé par Kevin Trudeau
                </p>
              )}
              <p className='mt-5 max-w-2xl text-lg leading-relaxed text-[#f3ecdd]/85'>{l.resume}</p>
              <div className='mt-7 flex flex-wrap items-center gap-4'>
                <a
                  href={`/library?livre=${l.id}`}
                  className='inline-flex rounded-full bg-[#e8c06a] px-6 py-3 font-bold text-[#101728] hover:bg-[#f3d48d]'
                >
                  Lire ce livre
                </a>
                {lecture && (
                  <span className='text-sm text-[#f3ecdd]/65'>Environ {lecture} de lecture</span>
                )}
              </div>
              <p className='mt-3 text-sm text-[#f3ecdd]/60'>
                Sur votre téléphone comme sur votre ordinateur. La liseuse peut aussi vous le lire à
                voix haute.
              </p>
            </div>
          </div>
        </div>
      </section>

      {chapitres.length > 0 && (
        <section className='mx-auto max-w-3xl px-5 pt-12 sm:px-8'>
          <h2 className='font-serif text-2xl font-bold'>Au fil des chapitres</h2>
          <ol className='mt-5 grid list-none gap-x-8 gap-y-2 sm:grid-cols-2'>
            {chapitres.map((c, i) => (
              <li
                key={`${i}-${c}`}
                className='border-b border-[#101728]/10 pb-2 text-[15px] leading-snug text-[#101728]/80'
              >
                {c}
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className='mx-auto max-w-3xl px-5 py-12 sm:px-8'>
        <h2 className='font-serif text-2xl font-bold'>Questions fréquentes</h2>
        <dl className='mt-6 space-y-6'>
          {questions.map(([q, r]) => (
            <div key={q}>
              <dt className='font-semibold'>{q}</dt>
              <dd className='mt-1 text-[15px] leading-relaxed text-[#101728]/75'>{r}</dd>
            </div>
          ))}
        </dl>
      </section>

      {memeAuteur.length > 0 && <Couvertures titre='Du même auteur' livres={memeAuteur} />}
      <Couvertures titre='D’autres classiques' livres={autres} />

      <section className='mx-auto max-w-5xl px-5 pb-12 sm:px-8'>
        <a href='/bibliotheque' className='font-semibold underline'>
          Voir les {CATALOGUE.length} livres de la bibliothèque
        </a>
      </section>

      <footer className='mx-auto flex max-w-5xl flex-col gap-3 px-5 py-8 text-sm text-[#101728]/60 sm:flex-row sm:justify-between sm:px-8'>
        <p>
          Traductions françaises © Lis et Lead, 2026 ·{' '}
          <a href='mailto:contact@lisetlead.com' className='underline'>
            contact@lisetlead.com
          </a>
        </p>
        <nav className='flex flex-wrap gap-x-5 gap-y-2'>
          <a href='/decouvrir' className='underline'>
            Découvrir Lis et Lead
          </a>
          <a href='/mentions-legales' className='underline'>
            Mentions légales
          </a>
          <a href='/confidentialite' className='underline'>
            Confidentialité
          </a>
        </nav>
      </footer>
    </main>
  );
}
