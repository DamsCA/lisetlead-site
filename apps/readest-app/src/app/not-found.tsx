import type { Metadata } from 'next';

// The page for an address that does not exist (audit of 30 Nov 2026: Next's own
// page said « This page could not be found », in English, with no way back).
// Drawn on the server, in the look of the site's other small pages.

export const metadata: Metadata = {
  title: { absolute: 'Page introuvable | Lis et Lead' },
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <main className='flex min-h-screen items-center justify-center bg-[#faf6ee] px-5 text-[#101728]'>
      <div className='w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-sm ring-1 ring-[#101728]/5'>
        <p className='text-sm font-bold'>Lis et Lead</p>
        <h1 className='mt-4 font-serif text-2xl font-bold'>Cette page n’existe pas.</h1>
        <a
          href='/'
          className='mt-6 inline-flex rounded-full bg-[#101728] px-6 py-3 text-sm font-bold text-[#f3ecdd]'
        >
          Retour à l’accueil
        </a>
      </div>
    </main>
  );
}
