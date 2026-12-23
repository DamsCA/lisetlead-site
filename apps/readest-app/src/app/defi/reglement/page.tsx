import type { Metadata } from 'next';
import BandeHaut from '@/components/BandeHaut';
import { REGLEMENT } from '@/libs/ouiread/defi';

// lisetlead.com/defi/reglement: the rules of the reading challenge, the same
// text as in the app (libs/ouiread/defi.ts, REGLEMENT). Apple asks for the
// rules inside the app and for a line saying Apple is not a sponsor (5.3.2).

export const metadata: Metadata = {
  title: { absolute: 'Règlement du défi lecture — Lis et Lead' },
  description: 'Le règlement du défi lecture Lis et Lead : durée, points, lots, gagnants.',
  alternates: { canonical: '/defi/reglement' },
};

export default function ReglementPage() {
  return (
    <main className='h-screen overflow-y-auto bg-[#faf6ee] text-[#101728] antialiased'>
      <BandeHaut />
      <div className='mx-auto max-w-3xl px-5 py-10 sm:px-8'>
        <a href='/defi' className='text-sm font-semibold text-[#354e89] underline'>
          ← Le défi lecture
        </a>
        <h1 className='mt-6 font-serif text-4xl font-bold'>Règlement du défi lecture</h1>
        <div className='mt-8 space-y-8'>
          {REGLEMENT.map(([titre, paragraphes], i) => (
            <section key={titre}>
              <h2 className='font-serif text-xl font-bold'>
                {i + 1}. {titre}
              </h2>
              {paragraphes.map((p) => (
                <p
                  key={p.slice(0, 40)}
                  className='mt-2 text-[15px] leading-relaxed text-[#101728]/80'
                >
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>
        <p className='mt-10 text-sm text-[#101728]/55'>
          Questions :{' '}
          <a href='mailto:contact@lisetlead.com' className='underline'>
            contact@lisetlead.com
          </a>
        </p>
      </div>
    </main>
  );
}
