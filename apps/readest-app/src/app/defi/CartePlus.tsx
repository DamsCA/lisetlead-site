import clsx from 'clsx';

/**
 * The prize of January 2027, as the stories and the bio link show it: the same card. It
 * is as tall as its words, never a fixed shape: a narrow phone or large letters cut nothing.
 */
export const CartePlus = ({ className }: { className?: string }) => (
  <div
    className={clsx(
      'relative w-full max-w-[19rem] -rotate-3 overflow-hidden rounded-[1.4rem] border-[2.5px] border-[#e8c06a] bg-[linear-gradient(135deg,#1c2b5c,#0f1836_58%,#26438a)] p-5 text-left shadow-[0_26px_50px_-18px_rgba(0,0,0,0.8),0_0_60px_-12px_rgba(232,192,106,0.45)]',
      className,
    )}
  >
    <p className='flex items-center gap-2.5'>
      <img src='/icon.png?v=3' alt='' width={34} height={34} className='rounded-[9px]' />
      <span className='font-display min-w-0 text-[1.15rem] font-bold leading-tight max-[359px]:text-base'>
        Lis et Lead <span className='text-[#f3d48d]'>Plus</span>
      </span>
    </p>
    <p className='font-display mt-4 text-[2.9rem] font-extrabold leading-none text-[#f3d48d]'>
      1 mois
    </p>
    <p className='mt-2 font-bold'>d’abonnement offert</p>
    <span
      aria-hidden='true'
      className='lel-reflet pointer-events-none absolute inset-0 bg-[linear-gradient(105deg,transparent_42%,rgba(255,255,255,0.28)_50%,transparent_58%)]'
    />
    <style>{REFLET}</style>
  </div>
);

const REFLET = `
.lel-reflet { transform: translateX(-100%); animation: lel-reflet 5s ease-in-out 1s infinite; }
@keyframes lel-reflet { 0%, 60% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .lel-reflet { animation: none; } }
`;
