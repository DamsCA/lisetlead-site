import type { Metadata } from 'next';

// The page of the TikTok bio link, like a Linktree but ours (owner's ask, 30 Nov
// 2026: « je veux que ce lien, lorsque la personne clique, il peut rester dans
// TikTok et il va pas être redirigé sur le navigateur »). TikTok opens it in its
// own browser, inside the app; nothing here sends the reader out to the phone's
// browser. Its shiny object is the gift book (owner's ask, same day: « une belle
// page liens avec l'objet brillant, Ça marche, conseillé par Kevin Trudeau »):
// Kevin calls « It Works » « the famous little red book » in his videos
// (memory: reference-kevin-parle-de-it-works-28-11). Then three buttons, in his
// order: the web app, the App Store, and Google Play (live there since 20 Dec 2026).
//
// Drawn on the server with no script of its own, so it shows at once even where
// the site's JavaScript is slow (TikTok's browser). The taps are counted by the
// script at the top of every page (utils/sondePage.ts, data-lel): liens_livre,
// liens_web, liens_app_store, liens_play; the page itself by MesureAudience.
//
// The App Store button (owner's go, 4 Dec 2026): TikTok's browser on an iPhone
// does not open App Store links, and on Android the App Store is no use. The same
// script (data-lel-app-store) shows #lel-aide-ios when the App Store did not open,
// and #lel-aide-android on an Android. Neither sends the reader to the browser.
//
// The Google Play button (owner's ask, 20 Dec 2026, the day the app went live on
// Google Play: « faire toutes les modifications maintenant sur les liens »): the
// same script (data-lel-play) shows #lel-aide-play when Google Play did not open,
// and #lel-aide-play-ios on an iPhone. In TikTok on Android, it asks the phone for
// the Google Play app (owner's ask, 28 Dec 2026), reading the address below.

const TITRE = 'Lis et Lead — trois livres offerts, lus en français';
const DESCRIPTION =
  '« It Works », le célèbre petit livre de 1926, écrit en anglais, que vous écoutez en français. Avec lui : « Ça marche » et « La formule de Kevin Trudeau ». Sur le web, sur iPhone et sur Android.';
const ICI = 'https://lisetlead.com/liens';
const APERCU = '/og-ouiread.png';

export const metadata: Metadata = {
  // A page for the bio link, not for search results (/ and /decouvrir are those).
  robots: { index: false, follow: true },
  title: { absolute: TITRE },
  description: DESCRIPTION,
  // Shared on TikTok, WhatsApp…, the card shows this page, not the home page's
  // (audit of 30 Nov 2026): its own title, description and address.
  openGraph: {
    type: 'website',
    url: ICI,
    title: TITRE,
    description: DESCRIPTION,
    locale: 'fr_FR',
    siteName: 'Lis et Lead',
    images: [{ url: APERCU, width: 1200, height: 630, alt: 'Lis et Lead' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITRE,
    description: DESCRIPTION,
    images: [APERCU],
  },
  other: {
    'apple-mobile-web-app-capable': 'yes',
    'twitter:domain': 'lisetlead.com',
    'twitter:url': ICI,
  },
};

// Live since 29 Nov 2026 (itunes lookup id 6839031055, checked 30 Nov in 8 countries).
// No country in the address: the App Store opens the reader's own.
const APP_STORE = 'https://apps.apple.com/app/lis-et-lead/id6839031055';

// Live since 20 Dec 2026 (Play Store page in 200, console « Mise à jour de l'appli publiée »).
// No language in the address: Google Play opens in the reader's own.
const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.lisetlead.app';

// Kevin's free training « How to Manifest Success » (owner's go, 18 Dec 2026: « pour
// TikTok, il faudrait le caler quelque part où les gens sont susceptibles de le voir…
// même si c'est en anglais »). His affiliate link from the portal, tagged utm_source=tiktok
// so the portal shows where the sign-ups come from. The portal closes the page on
// 31 Dec 2026: the button stops showing from 1 Jan 2027 (Réunion time) and is to be
// taken out of the code then.
const FORMATION_KEVIN = 'https://freecallwithkevin.com/exclusive?ref=dv8x7b&utm_source=tiktok';
const FORMATION_FIN = Date.parse('2026-12-31T20:00:00Z');

// Kevin Trudeau's monthly live call. It sits under the free training until that one
// closes, then takes its gold place at the top.
const MENTORAT_KEVIN = 'https://mentor.kevintrudeaufanclub.com/?ref=dv8x7b&utm_source=tiktok';

const EnDirect = () => (
  <svg viewBox='0 0 24 24' width='26' height='26' aria-hidden='true' fill='none'>
    <rect
      x='2.8'
      y='6.2'
      width='12.6'
      height='11.6'
      rx='2.6'
      stroke='currentColor'
      strokeWidth='1.8'
    />
    <path
      d='M15.4 10.6l5.8-3.2v9.2l-5.8-3.2'
      stroke='currentColor'
      strokeWidth='1.8'
      strokeLinejoin='round'
    />
    <circle cx='7.4' cy='10.4' r='1.6' fill='currentColor' />
  </svg>
);

const Lecture = () => (
  <svg viewBox='0 0 24 24' width='26' height='26' aria-hidden='true' fill='none'>
    <circle cx='12' cy='12' r='9.2' stroke='currentColor' strokeWidth='1.8' />
    <path d='M10 8.6v6.8l5.6-3.4L10 8.6z' fill='currentColor' />
  </svg>
);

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

// The shine on the book: a warm halo that breathes, a band of light that sweeps
// the cover, and a few twinkling stars. Still for readers who ask for less motion.
const STYLES = `
.lel-liens-scene { position: relative; display: flex; justify-content: center; padding: 1.4rem 0 0.4rem; }
.lel-liens-halo { position: absolute; left: 50%; top: 52%; width: 19rem; height: 19rem; transform: translate(-50%, -50%);
  border-radius: 999px; pointer-events: none;
  background: radial-gradient(circle, rgba(242, 193, 78, 0.55) 0%, rgba(200, 40, 50, 0.28) 38%, rgba(16, 23, 40, 0) 70%);
  animation: lel-liens-souffle 3.6s ease-in-out infinite; }
.lel-liens-livre { position: relative; display: block; width: 11.5rem; border-radius: 0.6rem; overflow: hidden;
  transform: rotate(-3deg);
  box-shadow: 0 26px 50px -18px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(232, 192, 106, 0.55), 0 0 42px rgba(242, 193, 78, 0.35);
  animation: lel-liens-flotte 5s ease-in-out infinite; }
.lel-liens-livre img { display: block; width: 100%; height: auto; }
.lel-liens-livre::after { content: ''; position: absolute; inset: -40% -60%; pointer-events: none;
  background: linear-gradient(105deg, rgba(255, 255, 255, 0) 42%, rgba(255, 244, 214, 0.55) 50%, rgba(255, 255, 255, 0) 58%);
  transform: translateX(-60%); animation: lel-liens-reflet 3.8s ease-in-out infinite; }
.lel-liens-offert { position: absolute; top: 0.9rem; right: -2.3rem; z-index: 2; width: 8.5rem; padding: 0.3rem 0;
  transform: rotate(45deg); text-align: center; font-size: 0.72rem; font-weight: 800; letter-spacing: 0.16em;
  color: #101728; background: linear-gradient(90deg, #f3d48d, #e8c06a, #f3d48d);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35); }
.lel-liens-etoile { position: absolute; color: #f3d48d; pointer-events: none; text-shadow: 0 0 10px rgba(242, 193, 78, 0.9);
  animation: lel-liens-scintille 2.4s ease-in-out infinite; }
@keyframes lel-liens-souffle { 0%, 100% { opacity: 0.75; transform: translate(-50%, -50%) scale(0.94); }
  50% { opacity: 1; transform: translate(-50%, -50%) scale(1.06); } }
@keyframes lel-liens-flotte { 0%, 100% { transform: rotate(-3deg) translateY(0); } 50% { transform: rotate(-2deg) translateY(-6px); } }
@keyframes lel-liens-reflet { 0%, 55% { transform: translateX(-60%); } 100% { transform: translateX(60%); } }
@keyframes lel-liens-scintille { 0%, 100% { opacity: 0.2; transform: scale(0.7); } 50% { opacity: 1; transform: scale(1.15); } }
@media (prefers-reduced-motion: reduce) {
  .lel-liens-halo, .lel-liens-livre, .lel-liens-livre::after, .lel-liens-etoile { animation: none; }
}
.lel-liens-aide[hidden] { display: none !important; }
`;

const ETOILES = [
  { top: '8%', left: '14%', taille: '1.1rem', delai: '0s' },
  { top: '22%', left: '82%', taille: '0.8rem', delai: '0.7s' },
  { top: '62%', left: '9%', taille: '0.7rem', delai: '1.3s' },
  { top: '78%', left: '86%', taille: '1rem', delai: '0.35s' },
  { top: '2%', left: '64%', taille: '0.65rem', delai: '1.8s' },
];

const bouton =
  'flex w-full items-center gap-4 rounded-2xl px-5 py-4 text-left transition active:scale-[0.98]';

const aide =
  'lel-liens-aide rounded-2xl bg-white/[0.07] px-4 py-3 text-left text-[15px] leading-snug ring-1 ring-[#e8c06a]/45';

export default function LiensPage() {
  return (
    <main className='h-screen overflow-y-auto bg-[radial-gradient(120%_70%_at_50%_0%,#223b78_0%,#101728_60%,#0b1120_100%)] text-[#f3ecdd] antialiased'>
      <style>{STYLES}</style>
      <div className='mx-auto flex min-h-full max-w-md flex-col items-center px-6 pb-10 pt-8 text-center'>
        <p className='flex items-center gap-2 text-sm font-bold tracking-tight text-[#f3ecdd]/90'>
          <img src='/icon.png' alt='' width={26} height={26} className='rounded-lg' />
          Lis et Lead
        </p>

        {Date.now() < FORMATION_FIN && (
          <a
            href={FORMATION_KEVIN}
            rel='noopener'
            data-lel='liens_formation_kevin'
            className={`${bouton} mt-5 bg-gradient-to-r from-[#f3d48d] via-[#e8c06a] to-[#f3d48d] text-[#101728] shadow-[0_12px_28px_-12px_rgba(232,192,106,0.9)]`}
          >
            <Lecture />
            <span>
              <span className='block text-[17px] font-bold leading-snug'>
                Formation gratuite de Kevin : comment manifester le succès
              </span>
              <span className='block text-[13px] font-medium opacity-75'>
                En anglais · gratuite jusqu’au 31 décembre
              </span>
            </span>
          </a>
        )}

        <a
          href={MENTORAT_KEVIN}
          rel='noopener'
          data-lel='liens_mentorat_kevin'
          className={`${bouton} mt-3.5 ${
            Date.now() < FORMATION_FIN
              ? 'bg-white/[0.07] text-[#f3ecdd] ring-1 ring-[#e8c06a]/60'
              : 'bg-gradient-to-r from-[#f3d48d] via-[#e8c06a] to-[#f3d48d] text-[#101728] shadow-[0_12px_28px_-12px_rgba(232,192,106,0.9)]'
          }`}
        >
          <EnDirect />
          <span>
            <span className='block text-[17px] font-bold leading-snug'>
              Kevin Trudeau en direct, chaque mois
            </span>
            <span className='block text-[13px] font-medium opacity-75'>
              Il enseigne sur Zoom, puis il répond aux questions
            </span>
          </span>
        </a>

        <div className='lel-liens-scene w-full'>
          <span className='lel-liens-halo' aria-hidden='true' />
          {ETOILES.map((e) => (
            <span
              key={`${e.top}-${e.left}`}
              className='lel-liens-etoile'
              aria-hidden='true'
              style={{ top: e.top, left: e.left, fontSize: e.taille, animationDelay: e.delai }}
            >
              ✦
            </span>
          ))}
          <a href='/' data-lel='liens_livre' className='lel-liens-livre'>
            <span className='lel-liens-offert'>OFFERT</span>
            <img
              src='/images/ca-marche-couverture.webp'
              alt='« Ça marche », de R. H. Jarrett'
              width={184}
              height={294}
            />
          </a>
        </div>

        <p className='mt-6 text-[13px] font-bold uppercase tracking-[0.16em] text-[#e8c06a]'>
          Conseillé par Kevin Trudeau
        </p>
        <h1
          className='mt-1.5 text-[2.4rem] font-extrabold leading-none tracking-tight text-[#f3d48d]'
          style={{ fontFamily: "'Bricolage Grotesque Variable', 'DM Sans Variable', sans-serif" }}
        >
          Ça marche
        </h1>
        <p className='mt-3 text-[15px] leading-relaxed text-[#f3ecdd]/85'>
          « It Works », le célèbre petit livre de 1926, écrit en anglais, que vous écoutez en
          français. Avec lui : « Ça marche » et « La formule de Kevin Trudeau ». À lire, ou à
          écouter à voix haute.
        </p>

        <nav className='mt-7 flex w-full flex-col gap-3.5' aria-label='Lis et Lead'>
          <a
            href='/'
            data-lel='liens_web'
            className={`${bouton} bg-[#e8c06a] text-[#101728] shadow-[0_12px_28px_-12px_rgba(232,192,106,0.9)]`}
          >
            <Livre />
            <span>
              <span className='block text-[17px] font-bold'>Recevoir mes 3 livres offerts</span>
              <span className='block text-[13px] font-medium opacity-75'>
                Dans l’application web, sans rien installer
              </span>
            </span>
          </a>

          <a
            href={APP_STORE}
            data-lel='liens_app_store'
            data-lel-app-store='1'
            className={`${bouton} bg-black text-white ring-1 ring-white/20`}
          >
            <Pomme />
            <span>
              <span className='block text-[17px] font-bold'>Télécharger dans l’App Store</span>
              <span className='block text-[13px] font-medium opacity-70'>Sur iPhone</span>
            </span>
          </a>

          <p id='lel-aide-ios' hidden aria-live='polite' className={aide}>
            <span className='flex items-center gap-2 font-bold text-[#f3d48d]'>
              <img src='/icon.png' alt='' width={22} height={22} className='shrink-0 rounded-md' />
              Ouvrez l’App Store et cherchez « Lis et Lead »
            </span>
            <span className='mt-1 block text-[13px] text-[#f3ecdd]/75'>
              Depuis cette page, l’App Store ne s’ouvre pas tout seul.
            </span>
          </p>

          <p id='lel-aide-android' hidden aria-live='polite' className={aide}>
            <span className='block font-bold text-[#f3d48d]'>Sur Android, prenez Google Play</span>
            <span className='mt-1 block text-[13px] text-[#f3ecdd]/75'>
              C’est le bouton juste en dessous, « Télécharger sur Google Play ».
            </span>
          </p>

          <a
            href={GOOGLE_PLAY}
            data-lel='liens_play'
            data-lel-play='1'
            className={`${bouton} bg-black text-white ring-1 ring-white/20`}
          >
            <GooglePlay />
            <span>
              <span className='block text-[17px] font-bold'>Télécharger sur Google Play</span>
              <span className='block text-[13px] font-medium opacity-70'>Sur Android</span>
            </span>
          </a>

          <p id='lel-aide-play' hidden aria-live='polite' className={aide}>
            <span className='flex items-center gap-2 font-bold text-[#f3d48d]'>
              <img src='/icon.png' alt='' width={22} height={22} className='shrink-0 rounded-md' />
              Ouvrez Google Play et cherchez « Lis et Lead »
            </span>
            <span className='mt-1 block text-[13px] text-[#f3ecdd]/75'>
              Depuis cette page, Google Play ne s’ouvre pas tout seul.
            </span>
          </p>

          <p id='lel-aide-play-ios' hidden aria-live='polite' className={aide}>
            <span className='block font-bold text-[#f3d48d]'>Sur iPhone, prenez l’App Store</span>
            <span className='mt-1 block text-[13px] text-[#f3ecdd]/75'>
              C’est le bouton juste au-dessus, « Télécharger dans l’App Store ».
            </span>
          </p>
        </nav>

        <p className='mt-4 text-[13px] text-[#f3ecdd]/60'>
          Inscription gratuite, sans carte bancaire
        </p>
        <p className='mt-auto pt-10 text-xs text-[#f3ecdd]/45'>lisetlead.com</p>
      </div>
    </main>
  );
}
