import type { Metadata } from 'next';

// The page of the TikTok bio link, like a Linktree but ours (owner's ask, 30 Nov
// 2026: « je veux que ce lien, lorsque la personne clique, il peut rester dans
// TikTok et il va pas être redirigé sur le navigateur »). TikTok opens it in its
// own browser, inside the app; nothing here sends the reader out to the phone's
// browser. Three buttons, in his order: the web app, the App Store, and Google
// Play, not out yet (the Android app is still in closed testing).
//
// Drawn on the server with no script of its own, so it shows at once even where
// the site's JavaScript is slow (TikTok's browser). The taps are counted by the
// script at the top of every page (utils/sondePage.ts, __lelEnvoyer): liens_web,
// liens_app_store, liens_play; the page itself by MesureAudience (« vue », /liens).

export const metadata: Metadata = {
  // A page for the bio link, not for search results (/ and /decouvrir are those).
  robots: { index: false, follow: true },
  title: { absolute: 'Lis et Lead — le site et l’appli' },
  description:
    'Lis et Lead traduit vos livres en français et vous les lit à voix haute. Sur le web, sur iPhone, et bientôt sur Android.',
};

// Live since 29 Nov 2026 (itunes lookup id 6839031055, checked 30 Nov in 8 countries).
// No country in the address: the App Store opens the reader's own.
const APP_STORE = 'https://apps.apple.com/app/lis-et-lead/id6839031055';

// Counts a tap (sondePage.ts sets __lelEnvoyer, except on the owner's devices).
const COMPTER_LES_TOUCHES = `document.addEventListener('click', function (e) {
  try {
    var b = e.target && e.target.closest ? e.target.closest('[data-lel]') : null;
    if (b && window.__lelEnvoyer) window.__lelEnvoyer(b.getAttribute('data-lel'));
  } catch (x) {}
}, true);`;

const Livre = () => (
  <svg viewBox='0 0 24 24' width='26' height='26' aria-hidden='true' fill='none'>
    <path
      d='M12 6.5C10.2 5.2 7.6 4.6 4 4.8v13.4c3.6-.2 6.2.4 8 1.7m0-13.4c1.8-1.3 4.4-1.9 8-1.7v13.4c-3.6-.2-6.2.4-8 1.7m0-13.4v13.4'
      stroke='currentColor'
      strokeWidth='1.8'
      strokeLinecap='round'
      strokeLinejoin='round'
    />
  </svg>
);

const Pomme = () => (
  <svg viewBox='0 0 384 512' width='24' height='24' aria-hidden='true' fill='currentColor'>
    <path d='M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z' />
  </svg>
);

const GooglePlay = () => (
  <svg viewBox='0 0 512 512' width='22' height='22' aria-hidden='true' fill='currentColor'>
    <path d='M325.3 234.3L104.6 13l280.8 161.2-60.1 60.1zM47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0zm425.2 225.6l-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8zM104.6 499l280.8-161.2-60.1-60.1L104.6 499z' />
  </svg>
);

const bouton =
  'flex w-full items-center gap-4 rounded-2xl px-5 py-4 text-left transition active:scale-[0.98]';

export default function LiensPage() {
  return (
    <main className='h-screen overflow-y-auto bg-[radial-gradient(120%_70%_at_50%_0%,#223b78_0%,#101728_60%,#0b1120_100%)] text-[#f3ecdd] antialiased'>
      <div className='mx-auto flex min-h-full max-w-md flex-col items-center px-6 pb-10 pt-14 text-center'>
        <img
          src='/icon.png'
          alt=''
          width={88}
          height={88}
          className='rounded-[1.4rem] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.7)] ring-1 ring-[#e8c06a]/40'
        />
        <h1
          className='mt-5 text-[2rem] font-extrabold leading-tight tracking-tight text-[#f3d48d]'
          style={{ fontFamily: "'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif" }}
        >
          Lis et Lead
        </h1>
        <p className='mt-2 text-[15px] leading-relaxed text-[#f3ecdd]/85'>
          La liseuse qui traduit vos livres en français et vous les lit à voix haute.
        </p>

        <nav className='mt-9 flex w-full flex-col gap-3.5' aria-label='Lis et Lead'>
          <a
            href='/'
            data-lel='liens_web'
            className={`${bouton} bg-[#e8c06a] text-[#101728] shadow-[0_12px_28px_-12px_rgba(232,192,106,0.9)]`}
          >
            <Livre />
            <span>
              <span className='block text-[17px] font-bold'>Application web</span>
              <span className='block text-[13px] font-medium opacity-75'>
                Lire tout de suite, sans rien installer
              </span>
            </span>
          </a>

          <a
            href={APP_STORE}
            data-lel='liens_app_store'
            className={`${bouton} bg-black text-white ring-1 ring-white/20`}
          >
            <Pomme />
            <span>
              <span className='block text-[17px] font-bold'>Télécharger dans l’App Store</span>
              <span className='block text-[13px] font-medium opacity-70'>Sur iPhone</span>
            </span>
          </a>

          <button
            type='button'
            data-lel='liens_play'
            aria-disabled='true'
            className={`${bouton} cursor-default bg-white/[0.06] text-[#f3ecdd]/60 ring-1 ring-white/15`}
          >
            <GooglePlay />
            <span>
              <span className='block text-[17px] font-bold'>Google Play</span>
              <span className='block text-[13px] font-medium'>Bientôt disponible</span>
            </span>
          </button>
        </nav>

        <p className='mt-auto pt-12 text-xs text-[#f3ecdd]/45'>lisetlead.com</p>
      </div>
      <script dangerouslySetInnerHTML={{ __html: COMPTER_LES_TOUCHES }} />
    </main>
  );
}
