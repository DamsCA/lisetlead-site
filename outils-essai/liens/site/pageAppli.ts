// The two pages that lead to the phone apps, each a complete HTML document of its own:
// - lisetlead.com/liens, the address in the TikTok bio (owner's ask, 30 Nov 2026: « une
//   belle page liens avec l'objet brillant »);
// - lisetlead.com/appli, the last step before the App Store or Google Play.
//
// Owner's ask, 30 Dec 2026: « Au lieu d'envoyer les gens recevoir les 3 livres dans
// l'application web, fais en sorte que les gens comprennent qu'ils vont recevoir maintenant
// dans l'App Store ou le Google Play. L'application web, on le met un peu de côté. Faut
// mettre en lumière les applications. » So the scene tells it without a word (the store, a
// finger on « Obtenir », the app opens, the three books fly in), the one gold button leads
// to the store of the reader's own phone, and the site keeps a small line.
//
// Two pages, because TikTok's own browser does not open the stores' addresses, while it
// hands an ordinary link to our site over to the phone's browser (always on an iPhone, most
// of the time on Android: counted from 5 to 30 Dec 2026). There, the App Store and Google
// Play open at the first tap. So inside TikTok the gold button of /liens is a plain link to
// /appli; everywhere else it is the store itself. Some Android versions of TikTok stay on
// their own browser: /appli then asks the phone for the store, and says how to find the app
// there when nothing opens.
//
// No React here: the site's scripts are heavy (the former /liens showed nothing until they
// had run, 7.7 s on a middling phone), and a page opened from a bio link must show at once.
// The phone is read from the request, so the page holds one button and needs no script to
// choose it.
//
// The gift itself: libs/ouiread/welcomeGift.ts, for every new account, in the apps as on
// the site.

export const APP_STORE = 'https://apps.apple.com/app/lis-et-lead/id6839031055';
export const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.lisetlead.app';
const APP_STORE_ID = '6839031055';
/** The name in both stores, as a reader sees it there. */
const NOM_BOUTIQUE = 'Lis et Lead: lire à voix haute';

// Kevin's free training « How to Manifest Success » (owner's go, 18 Dec 2026). His affiliate
// link from the portal, tagged utm_source=tiktok so the portal shows where the sign-ups come
// from. The portal closes the page on 31 Dec 2026: the button goes away by itself then.
const FORMATION_KEVIN = 'https://freecallwithkevin.com/exclusive?ref=dv8x7b&utm_source=tiktok';
export const FORMATION_FIN = Date.parse('2026-12-31T20:00:00Z');

// Kevin Trudeau's monthly live call. Under the free training until that one closes, then
// alone at the top.
const MENTORAT_KEVIN = 'https://mentor.kevintrudeaufanclub.com/?ref=dv8x7b&utm_source=tiktok';

export type NomPage = 'liens' | 'appli';
type Telephone = 'iphone' | 'android' | 'autre';

export interface Demande {
  page: NomPage;
  /** The reader's browser, from the request. */
  navigateur: string;
  maintenant: number;
  /** utils/sondePage.ts, the counting script of every page of the site. */
  sonde: string;
}

export const lireTelephone = (navigateur: string): Telephone =>
  /iPhone|iPad|iPod/i.test(navigateur)
    ? 'iphone'
    : /Android/i.test(navigateur)
      ? 'android'
      : 'autre';

const DANS_TIKTOK = /musical_ly|BytedanceWebview|TikTok|trill_/i;

/** French spacing: no line starts with « : », and the stores' names are never cut in two. */
const espaces = (html: string) =>
  html
    .replace(/ ([:;!?»])/g, '\u00a0$1')
    .replace(/« /g, '«\u00a0')
    .replace(/App Store/g, 'App\u00a0Store')
    .replace(/Google Play/g, 'Google\u00a0Play');

// ---------- Drawings ----------

const POMME = `<svg viewBox="0 0 384 512" width="26" height="26" aria-hidden="true" fill="currentColor"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>`;
const PLAY = `<svg viewBox="0 0 512 512" width="24" height="24" aria-hidden="true" fill="currentColor"><path d="M325.3 234.3L104.6 13l280.8 161.2-60.1 60.1zM47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0zm425.2 225.6l-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8zM104.6 499l280.8-161.2-60.1-60.1L104.6 499z"/></svg>`;
const LECTURE = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none"><circle cx="12" cy="12" r="9.2" stroke="currentColor" stroke-width="1.8"/><path d="M10 8.6v6.8l5.6-3.4L10 8.6z" fill="currentColor"/></svg>`;
const EN_DIRECT = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none"><rect x="2.8" y="6.2" width="12.6" height="11.6" rx="2.6" stroke="currentColor" stroke-width="1.8"/><path d="M15.4 10.6l5.8-3.2v9.2l-5.8-3.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7.4" cy="10.4" r="1.6" fill="currentColor"/></svg>`;
const LOUPE = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none"><circle cx="10.5" cy="10.5" r="6.2" stroke="currentColor" stroke-width="2"/><path d="M15.2 15.2L20 20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

// The gold seal, a star of 22 points: which store the app is in.
const SCEAU_POINTS = Array.from({ length: 44 }, (_, i) => {
  const rayon = i % 2 ? 43.5 : 49;
  const angle = (Math.PI * i) / 22;
  return `${(50 + rayon * Math.cos(angle)).toFixed(1)},${(50 + rayon * Math.sin(angle)).toFixed(1)}`;
}).join(' ');
const sceau = (tel: Telephone) =>
  `<span class="sceau"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="or" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe6b2"/><stop offset=".5" stop-color="#e8c06a"/><stop offset="1" stop-color="#c8963a"/></linearGradient></defs><polygon points="${SCEAU_POINTS}" fill="url(#or)"/><circle cx="50" cy="50" r="38" fill="none" stroke="#101728" stroke-opacity=".3" stroke-width="1.2"/></svg><span>${
    tel === 'iphone'
      ? `${POMME}App Store`
      : tel === 'android'
        ? `${PLAY}Google<br>Play`
        : 'iPhone<br>et Android'
  }</span></span>`;

const LIVRES = [
  {
    image: 'ca-marche',
    titre: 'Ça marche',
    court: 'Ça marche',
    texte: 'Le petit livre de 1926 conseillé par Kevin Trudeau, en français.',
  },
  {
    image: 'it-works',
    titre: 'It Works',
    court: 'It Works',
    texte: 'Le texte d’origine : l’appli vous le traduit et vous le lit en français.',
  },
  {
    image: 'guide-formule',
    titre: 'La formule de Kevin Trudeau',
    court: 'La formule',
    texte: 'Notre guide : 6 ingrédients de sa formule, avec l’exercice de chacun.',
  },
];

const couverture = (nom: string) => `/images/appli/${nom}.webp`;
const ICONE =
  '<img class="icone" src="/images/appli/icone.webp" alt="" width="96" height="96" decoding="async">';

// The scene, in a loop of 12 seconds: the app's page in the store, the finger on the button,
// the app opens on its empty shelf, the mascot's three books land there one after the other,
// and the phone says they have arrived. Its movements change opacity and transform only: the
// phone's graphics chip draws those, all in step. Anything else would be drawn by the page
// itself, and fall behind the books on a slow phone that is still loading.
const scene = (tel: Telephone) => `<span class="plateau">
<span class="tel"><span class="ecran">
<span class="tete"><b>Lis et Lead</b><i>${LOUPE}</i><i class="plein">+</i></span>
<span class="etagere">${LIVRES.map((l) => `<span class="place"><i></i><b>${l.court}</b></span>`).join('')}</span>
<span class="suite"><span><small>À voix haute</small><b>Écouter « Ça marche »</b></span><i><u></u><u></u><u></u></i></span>
<span class="magasin${tel === 'android' ? ' play' : ''}">${ICONE}<span class="nom"><b>${NOM_BOUTIQUE}</b>${
  tel === 'android' ? '' : '<small>Livre développement personnel</small>'
}</span><span class="installer">${tel === 'android' ? 'Installer' : 'Obtenir'}</span><span class="vues"><i></i><i></i><i></i></span><span class="doigt"></span></span>
<span class="statut"><b>9:41</b><i></i></span>
<span class="avis">${ICONE}<span><b>Lis et Lead</b>Vos 3 livres sont arrivés</span></span>
</span></span>
${LIVRES.map(
  (l, i) =>
    `<img class="livre l${i + 1}" src="${couverture(l.image)}" alt="" width="300" height="${l.image === 'guide-formule' ? 426 : 480}">`,
).join('')}
<span class="eclats">${Array.from(
  { length: 12 },
  (_, i) => `<i style="--a:${i * 30 + (i % 2) * 11}deg;--d:${i % 3}"></i>`,
).join('')}</span>
</span>
<img class="mascotte" src="/images/appli/cadeau.webp" alt="" width="292" height="594">
${sceau(tel)}`;

// ---------- Style ----------

const STYLE = `
@font-face{font-family:Bricolage;src:url(/fonts/bricolage-800.woff2) format("woff2");font-weight:800;font-display:swap}
@font-face{font-family:"DM Sans";src:url(/fonts/dm-sans-400-800.woff2) format("woff2-variations"),url(/fonts/dm-sans-400-800.woff2) format("woff2");font-weight:400 800;font-display:swap}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
html{background:#0b1120;-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{position:relative;font-family:"DM Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f3ecdd;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
body::before{content:"";position:absolute;left:0;right:0;top:0;z-index:-2;height:100vh;height:100svh;background:radial-gradient(125% 31% at 50% 31%,#26438a 0,rgba(38,67,138,.72) 28%,rgba(38,67,138,.3) 62%,rgba(38,67,138,0) 100%)}
a{color:inherit;text-decoration:none}
a:focus-visible,button:focus-visible{outline:3px solid #f3d48d;outline-offset:3px}
main{max-width:28rem;min-height:100vh;min-height:100svh;margin:0 auto;padding:13px 20px 0;display:flex;flex-direction:column;align-items:center;text-align:center}
.marque{display:flex;align-items:center;gap:8px;font-size:14px;font-weight:700}
.marque img{border-radius:7px;box-shadow:0 0 0 1px rgba(243,236,221,.22)}
h1,.titre{font-family:Bricolage,"DM Sans",system-ui,sans-serif;font-weight:800;letter-spacing:-.025em}
h1,.sous{position:relative;z-index:1}
h1{margin-top:14px;font-size:clamp(28px,8.9vw,38px);line-height:1.12;text-wrap:balance}
h1 mark{display:inline-block;padding:0 .22em .06em;border-radius:.16em;color:#101728;background:#e8c06a}
.sous{margin-top:8px;font-size:15px;line-height:1.4;color:rgba(243,236,221,.84);text-wrap:balance}
.sous span{display:block}

.kevin{width:100%;margin-top:11px;display:grid;gap:8px}
.kevin a{display:flex;align-items:center;gap:10px;min-height:54px;padding:7px 12px;border-radius:16px;text-align:left;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(232,192,106,.5)}
.kevin a:first-child{color:#101728;background:#f3ecdd;box-shadow:none}
.kevin a:active{transform:scale(.985)}
.kevin svg{flex:none}
.kevin b,.kevin small{display:block}
.kevin b{font-size:clamp(13.8px,3.85vw,15px);line-height:1.25}
.kevin small{font-size:clamp(11.2px,3.1vw,13px);line-height:1.3;opacity:.8}

.tableau{position:relative;align-self:center;flex:none;width:min(100vw,48em);margin-top:-8.6em;padding-top:9em;overflow:hidden;font-size:clamp(7px,min(2.56vw,1.38vh),11.6px)}
.tableau::after{content:"";position:absolute;left:0;right:0;bottom:0;height:6.6em;background:linear-gradient(rgba(11,17,32,0),#0b1120 88%);pointer-events:none}
.rayons{position:absolute;left:50%;top:0;width:48em;height:48em;margin-left:-24em;overflow:hidden;pointer-events:none;-webkit-mask-image:radial-gradient(closest-side,#000 25%,transparent);mask-image:radial-gradient(closest-side,#000 25%,transparent)}
.rayons::before{content:"";position:absolute;left:50%;top:50%;width:52em;height:52em;margin:-26em;border-radius:50%;background:repeating-conic-gradient(rgba(243,212,141,.17) 0 7deg,rgba(243,212,141,0) 7deg 15deg);animation:tourne 70s linear infinite}
.scene{position:relative;display:block;height:33.5em}
.scene>*{position:absolute;margin-left:-19.5em}
.plateau>*,.ecran>*{position:absolute}
.plateau{left:50%;top:0;width:39em;height:33.5em;animation:balance 8s ease-in-out infinite alternate}
.tel{left:1.5em;top:1.3em;width:23.6em;height:48em;padding:.7em;border-radius:4.1em;background:linear-gradient(150deg,#3a4668,#0b101d 30%);box-shadow:0 0 0 .12em rgba(232,192,106,.55),0 3em 6em -1em rgba(0,0,0,.75),0 0 6em rgba(242,193,78,.22)}
.ecran{position:relative;isolation:isolate;display:block;height:100%;border-radius:3.45em;overflow:hidden;color:#101728;background:linear-gradient(#f1f3fc,#e4e8f6);text-align:left}
.statut{left:1.9em;right:1.7em;top:.95em;display:flex;justify-content:space-between;align-items:center}
.statut b{font-size:1.05em}
.statut i{width:2em;height:1em;border-radius:.3em;background:#101728}
.tete{left:1.1em;right:1.1em;top:3.1em;display:flex;align-items:center;gap:.6em}
.tete b{flex:1;font:800 1.8em/1 Bricolage,sans-serif;letter-spacing:-.03em}
.tete i{display:grid;place-items:center;width:2.7em;height:2.7em;border-radius:50%;background:#fffdf8;font-style:normal}
.tete svg{width:1.4em;height:1.4em}
.tete .plein{color:#fff;background:#101728;font-weight:500}
.etagere{left:1.1em;top:7.1em;display:flex;gap:.7em}
.place{width:6.2em}
.place i{display:block;height:9.92em;border-radius:.55em;border:.13em dashed rgba(16,23,40,.22);background:rgba(255,255,255,.55)}
.place b{display:block;margin-top:.55em;font-size:.98em;line-height:1.2;white-space:nowrap}
.suite{left:1.1em;right:1.1em;top:20.4em;display:flex;align-items:center;justify-content:space-between;padding:1.05em 1.2em;border-radius:1.5em;color:#f3ecdd;background:#101728}
.suite small{display:block;font-size:.98em;color:#e8c06a}
.suite b{font-size:1.2em}
.suite i{display:flex;align-items:center;justify-content:center;gap:.28em;width:3.1em;height:3.1em;border-radius:50%;background:#e8c06a}
.suite u{width:.32em;height:1.35em;border-radius:1em;background:#101728;animation:son .9s ease-in-out infinite alternate}
.suite u:nth-child(2){animation-duration:.62s}
.suite u:nth-child(3){animation-duration:.78s}
.avis{left:.7em;right:.7em;top:.7em;display:flex;align-items:center;gap:.8em;padding:.8em .9em;border-radius:1.7em;background:#fffdf8;box-shadow:0 .8em 2em -.6em rgba(16,23,40,.5);animation:avis 12s ease-in-out infinite}
.avis img{width:3em;height:3em;border-radius:.75em}
.avis span{font-size:1.12em;line-height:1.3;white-space:nowrap}
.avis b{display:block}
.magasin{inset:0;background:#fff;transform-origin:22% 18%;animation:magasin 12s infinite}
.magasin>*{position:absolute}
.magasin .icone{left:1.2em;top:3.6em;width:6.2em;height:6.2em;border-radius:1.45em;box-shadow:0 .3em 1em -.3em rgba(16,23,40,.45)}
.nom{left:8.4em;right:.8em;top:3.5em}
.nom b{display:block;font-size:1.28em;line-height:1.16;letter-spacing:-.01em}
.nom small{display:block;margin-top:.25em;font-size:.86em;line-height:1.2;color:#7a8091;white-space:nowrap}
.installer{left:8.4em;top:8em;padding:.42em 1.25em;border-radius:9em;font-size:1.1em;font-weight:700;color:#fff;background:#0a7aff;animation:presse 12s infinite}
.play .nom b{font-size:1.45em}
.play .installer{left:1em;right:1em;top:10.1em;padding:.62em;text-align:center;background:#0b57d0}
.vues{left:1.2em;top:12em;display:flex;gap:.7em}
.play .vues{top:15em}
.vues i{width:9.4em;height:14.1em;border-radius:1em;background:url(/images/appli/fiche.webp) 0 0/300% 100%;box-shadow:0 0 0 .08em rgba(16,23,40,.12)}
.vues i:nth-child(2){background-position:50% 0}
.vues i:nth-child(3){background-position:100% 0}
.doigt{left:11em;top:7.4em;width:3.6em;height:3.6em;border-radius:50%;background:rgba(16,23,40,.24);box-shadow:0 0 0 .16em rgba(255,255,255,.75),0 .5em 1em rgba(16,23,40,.35);opacity:0;animation:doigt 12s infinite}
.play .doigt{left:12em;top:9.8em}
.livre{top:9.1em;width:6.2em;height:9.92em;object-fit:cover;border-radius:.5em;box-shadow:0 0 0 .1em rgba(243,212,141,.75),0 1em 1.8em -.6em rgba(0,0,0,.65);opacity:0;will-change:transform,opacity}
.l1{left:3.3em;animation:l1 12s infinite}
.l2{left:10.2em;animation:l2 12s infinite}
.l3{left:17.1em;animation:l3 12s infinite}
.eclats{left:13.3em;top:13em;width:0;height:0}
.eclats i{position:absolute;width:.75em;height:.75em;margin:-.37em;border-radius:50% 0;background:#f3d48d;opacity:0;animation:eclat 12s ease-out infinite}
.eclats i:nth-child(3n){background:#fff6df;width:.5em;height:.5em}
.eclats i:nth-child(3n+1){background:#d8453f}
.scene .mascotte{left:50%;margin-left:7em;bottom:1.7em;width:10.6em;height:21.56em;transform-origin:50% 100%;filter:drop-shadow(0 1em 1.2em rgba(0,0,0,.45));animation:saute 12s ease-in-out infinite}
.scene .sceau{left:50%;margin-left:7.6em;top:1.5em;width:9.4em;height:9.4em;filter:drop-shadow(0 .5em .8em rgba(0,0,0,.4));animation:bat 3.2s ease-in-out infinite}
.sceau>*{position:absolute;inset:0;width:100%;height:100%}
.sceau>span{display:flex;flex-direction:column;align-items:center;justify-content:center;font:800 1.24em/1.12 Bricolage,sans-serif;letter-spacing:-.02em;color:#101728}
.sceau>span svg{width:1.9em;height:1.9em;margin-bottom:.15em}
@keyframes tourne{to{transform:rotate(1turn)}}
@keyframes son{from{transform:scaleY(.35)}}
@keyframes balance{from{transform:perspective(75em) rotateY(-11deg) rotateX(3deg)}to{transform:perspective(75em) rotateY(-4deg) rotateX(1deg)}}
@keyframes bat{0%,100%{transform:rotate(10deg) scale(1)}50%{transform:rotate(6deg) scale(1.06)}}
@keyframes magasin{0%,11%{opacity:1;transform:none;animation-timing-function:cubic-bezier(.5,0,.8,.4)}15%,96%{opacity:0;transform:scale(1.7)}96.1%{opacity:0;transform:none}100%{opacity:1;transform:none}}
@keyframes presse{0%,8%,11%,100%{transform:none}9.5%{transform:scale(.88)}}
@keyframes doigt{0%,2%{opacity:0;transform:translate(5em,7em)}7%,8%{opacity:1;transform:none}9.5%{opacity:1;transform:scale(.72)}11%{opacity:1;transform:none}13%,100%{opacity:0;transform:scale(1.3)}}
@keyframes saute{0%,13.5%,20%,22%,28%,30%,36%,100%{transform:none}15%,23.5%,31.5%{transform:scale(1.05,.92)}17%,25%,33%{transform:translateY(-1.3em) scale(.97,1.04)}}
@keyframes l1{0%,15%{opacity:0;transform:translate(23em,7em) scale(.08) rotate(28deg);animation-timing-function:cubic-bezier(.2,.8,.3,1)}16.5%{opacity:1}21.5%{opacity:1;transform:translate(6.9em,-1.9em) scale(1.85) rotate(-6deg);animation-timing-function:ease-in-out}25.5%{transform:translate(6.6em,-2.2em) scale(1.9) rotate(-3deg);animation-timing-function:cubic-bezier(.5,0,.8,.5)}29.5%{transform:translate(0,.35em) scale(.95);animation-timing-function:ease-out}31%,93%{opacity:1;transform:none}95.5%,100%{opacity:0;transform:translate(0,-1em) scale(.92)}}
@keyframes l2{0%,23%{opacity:0;transform:translate(16em,7em) scale(.08) rotate(28deg);animation-timing-function:cubic-bezier(.2,.8,.3,1)}24.5%{opacity:1}29.5%{opacity:1;transform:translate(.4em,-1.9em) scale(1.85) rotate(5deg);animation-timing-function:ease-in-out}33.5%{transform:translate(.2em,-2.2em) scale(1.9) rotate(2deg);animation-timing-function:cubic-bezier(.5,0,.8,.5)}37.5%{transform:translate(0,.35em) scale(.95);animation-timing-function:ease-out}39%,93.4%{opacity:1;transform:none}95.8%,100%{opacity:0;transform:translate(0,-1em) scale(.92)}}
@keyframes l3{0%,31%{opacity:0;transform:translate(9em,7em) scale(.08) rotate(28deg);animation-timing-function:cubic-bezier(.2,.8,.3,1)}32.5%{opacity:1}37.5%{opacity:1;transform:translate(-6.4em,-1.9em) scale(1.85) rotate(-5deg);animation-timing-function:ease-in-out}41.5%{transform:translate(-6.2em,-2.2em) scale(1.9) rotate(-2deg);animation-timing-function:cubic-bezier(.5,0,.8,.5)}45.5%{transform:translate(0,.35em) scale(.95);animation-timing-function:ease-out}47%,93.8%{opacity:1;transform:none}96%,100%{opacity:0;transform:translate(0,-1em) scale(.92)}}
@keyframes avis{0%,47%{opacity:0;transform:translateY(-6em)}51%,88%{opacity:1;transform:none}91.5%,100%{opacity:0;transform:translateY(-6em)}}
@keyframes eclat{0%,45%{opacity:0;transform:rotate(var(--a)) translateX(1em) scale(.4)}47.5%{opacity:1}60%,100%{opacity:0;transform:rotate(var(--a)) translateX(calc(12em + var(--d)*2em)) scale(1.3)}}

.livres,.etapes{width:100%;margin-top:14px;padding:16px;border-radius:22px;text-align:left;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(232,192,106,.25)}
.titre{font-size:20px;line-height:1.2}
.livres ul,.etapes ol{list-style:none;padding:0;display:grid;gap:13px}
.livres ul{margin-top:13px}
.livres li,.etapes li{display:flex;align-items:center;gap:13px}
.livres li img{flex:none;width:50px;height:80px;object-fit:cover;border-radius:5px;box-shadow:0 0 0 1px rgba(243,212,141,.5)}
.livres b{display:block;font-size:16px;color:#f3d48d}
.livres li span{font-size:14px;line-height:1.4;color:rgba(243,236,221,.86)}
.etapes{margin-top:4px}
.etapes li{font-size:15px;line-height:1.35}
.etapes li i{flex:none;display:grid;place-items:center;width:28px;height:28px;border-radius:50%;font:800 15px Bricolage,sans-serif;color:#101728;background:#e8c06a}
.etapes li b{color:#f3d48d}
.pied{display:grid;gap:8px;margin:16px 0 2px;font-size:13.5px;color:rgba(243,236,221,.62)}
.pied a{padding:4px 8px;text-decoration:underline;text-underline-offset:3px;text-decoration-color:rgba(243,236,221,.35)}

.action{position:-webkit-sticky;position:sticky;bottom:0;z-index:5;align-self:stretch;margin:auto -20px 0;padding:26px 20px calc(9px + env(safe-area-inset-bottom));background:linear-gradient(rgba(11,17,32,0),rgba(11,17,32,.97) 26px,#0b1120)}
.bouton{position:relative;display:flex;align-items:center;gap:13px;min-height:66px;padding:10px 14px 10px 17px;border-radius:21px;text-align:left;color:#101728;background:linear-gradient(100deg,#f8dfa3,#e8c06a 45%,#f3d48d);box-shadow:0 14px 34px -12px rgba(232,192,106,.85),inset 0 1px 0 rgba(255,255,255,.6);transition:transform .15s,opacity .2s}
.bouton:active{transform:scale(.97)}
.bouton>*{position:relative}
.reflet{position:absolute;inset:0;border-radius:inherit;overflow:hidden}
.reflet::before{content:"";position:absolute;inset:0;background:linear-gradient(105deg,rgba(255,255,255,0) 40%,rgba(255,255,255,.75) 50%,rgba(255,255,255,0) 60%);transform:translateX(-100%);animation:reflet 4.2s ease-in-out infinite}
.bouton svg{flex:none;width:30px;height:30px}
.bouton b,.bouton small{display:block}
.bouton b{font-size:clamp(16px,4.55vw,18.5px);line-height:1.2;letter-spacing:-.015em}
.bouton small{margin-top:2px;font-size:14px;font-weight:600;opacity:.8}
.noir{color:#fff;background:#000;box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}
.noir .reflet{display:none}
.deux{display:grid;gap:10px}
.gratuit{margin-top:7px;font-size:12.5px;color:rgba(243,236,221,.62)}
.pluie{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
.pluie i{position:absolute;width:13px;height:13px;margin:-6px;border-radius:50% 0;background:#f3d48d;opacity:0}
.pluie i:nth-child(3n){background:#fff6df;width:8px;height:8px}
.pluie i:nth-child(3n+1){background:#d8453f}
.go .pluie i{animation:pluie .85s ease-out both}
@keyframes reflet{0%,55%{transform:translateX(-100%)}100%{transform:translateX(100%)}}
@keyframes pluie{0%{opacity:1;transform:translate(0,0) scale(.5)}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(200deg) scale(1.4)}}

.fiche{position:fixed;inset:0;z-index:20;display:flex;align-items:flex-end;justify-content:center}
.fiche>button{position:absolute;inset:0;border:0;background:rgba(6,10,20,.62)}
.fiche>div{position:relative;width:100%;max-width:28rem;padding:22px 20px calc(20px + env(safe-area-inset-bottom));border-radius:28px 28px 0 0;color:#101728;background:#f3ecdd;text-align:center;animation:monte .38s cubic-bezier(.2,.9,.25,1) both}
.fiche .titre{padding:0 26px;font-size:23px;text-wrap:balance}
.croix{position:absolute;right:12px;top:12px;width:38px;height:38px;border:0;border-radius:50%;font-size:24px;line-height:1;color:#101728;background:rgba(16,23,40,.08)}
.recherche{margin-top:16px;padding:12px;border-radius:20px;text-align:left;background:#fff;box-shadow:0 10px 26px -16px rgba(16,23,40,.6)}
.barre{display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:13px;font-size:16px;font-weight:600;background:#e9ebf2}
.barre b{overflow:hidden;white-space:nowrap;width:5.35em;border-right:2px solid #2f6df6;animation:tape 3.6s steps(11) infinite}
.trouve{display:flex;align-items:center;gap:11px;padding:12px 4px 2px}
.trouve img{width:52px;height:52px;border-radius:12px}
.trouve span{flex:1;font-size:13px;line-height:1.3;color:#5b6276}
.trouve span b{display:block;margin-bottom:2px;font-size:15px;line-height:1.2;color:#101728}
.trouve i{padding:7px 14px;border-radius:99px;font:700 13.5px "DM Sans",sans-serif;color:#fff;background:#0a7aff}
.copier{width:100%;min-height:58px;margin-top:16px;border:0;border-radius:18px;font:700 17px "DM Sans",sans-serif;color:#f3d48d;background:#101728}
.site{display:inline-block;margin-top:12px;padding:4px 8px;font-size:14px;text-decoration:underline;text-underline-offset:3px;color:rgba(16,23,40,.7)}
@keyframes monte{from{transform:translateY(100%)}}
@keyframes tape{0%,8%{width:0}55%,100%{width:5.35em}}

@media (min-width:640px){main{max-width:30rem}.deux{grid-template-columns:1fr 1fr}.fiche{align-items:center}.fiche>div{border-radius:28px}}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important}.livre,.avis{opacity:1}.magasin{display:none}.plateau{transform:perspective(75em) rotateY(-7deg) rotateX(2deg)}}
`;

// ---------- Behaviour ----------
//
// Plain ES5, like utils/sondePage.ts, which counts the taps (data-lel) and lends
// window.__lelEnvoyer. Nothing here is needed to reach the stores: without it, the buttons
// are plain links.
//
// - App Store and Google Play outside TikTok: the link itself; « parti » when the store came
//   to the front.
// - In TikTok on Android (/appli shown in TikTok's own browser): the phone is asked for the
//   Google Play app, with the address Google's own page uses for « Voir dans l'appli Play
//   Store », then with market: in a hidden frame (an unknown address shows its error in
//   there, not over the page). From 28 to 30 Dec 2026, TikTok let neither through for the
//   3 readers who tried, but some versions may.
// - When nothing opened: the sheet with the name to look for, which one tap copies.
const COMPORTEMENT = `(function(){
  var d=document,w=window,l=w.location,ua=navigator.userAgent||'';
  var envoyer=w.__lelEnvoyer||function(){};
  w.__lelVue=true;
  envoyer('vue');
  var tiktok=/musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua);
  var fiche=d.getElementById('fiche');
  var essai=false,dite=false;
  var ouvrir=function(nom){
    if(!fiche)return;
    fiche.hidden=false;
    if(!dite){dite=true;envoyer('liens_'+nom+'_bloque');}
  };
  var fermer=function(){if(fiche)fiche.hidden=true;};
  var fete=function(){
    var c=d.body.classList;
    c.remove('go');void d.body.offsetWidth;c.add('go');
    setTimeout(function(){c.remove('go');},900);
  };
  var boutique=function(ev,bouton,nom){
    if(essai){ev.preventDefault();return;}
    essai=true;
    var demander=nom==='play'&&tiktok&&/Android/i.test(ua);
    var devant=d.hasFocus(),parti=false,cadre=null;
    var question=function(){return devant&&!d.hasFocus();};
    var partir=function(){if(!parti){parti=true;envoyer('liens_'+nom+'_parti');}};
    var siCachee=function(){if(d.visibilityState==='hidden')partir();};
    d.addEventListener('visibilitychange',siCachee);
    w.addEventListener('pagehide',partir);
    if(demander){
      ev.preventDefault();
      bouton.style.opacity='.6';
      var page=bouton.href;
      setTimeout(function(){
        if(parti||question())return;
        cadre=d.createElement('iframe');
        cadre.style.display='none';
        cadre.src='market://details'+page.slice(page.indexOf('?'));
        d.body.appendChild(cadre);
      },900);
      l.href='intent://'+page.replace(/^https:\\/\\//,'')+'#Intent;scheme=https;action=android.intent.action.VIEW;package=com.android.vending;end';
    }
    setTimeout(function(){
      essai=false;
      d.removeEventListener('visibilitychange',siCachee);
      w.removeEventListener('pagehide',partir);
      bouton.style.opacity='';
      if(cadre&&cadre.parentNode)cadre.parentNode.removeChild(cadre);
      if(!parti&&d.visibilityState!=='hidden')ouvrir(nom);
    },demander?2000:tiktok?1200:4000);
  };
  var copier=function(bouton){
    var nom='Lis et Lead';
    var fait=function(){
      bouton.textContent=bouton.getAttribute('data-fait');
      envoyer('liens_nom_copie');
    };
    var autrement=function(){
      var t=d.createElement('textarea');
      t.value=nom;t.setAttribute('readonly','');t.style.position='fixed';t.style.opacity='0';
      d.body.appendChild(t);t.select();t.setSelectionRange(0,99);
      var ok=false;
      try{ok=d.execCommand('copy');}catch(e){}
      d.body.removeChild(t);
      if(ok)fait();
    };
    try{
      if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(nom).then(fait,autrement);return;}
    }catch(e){}
    autrement();
  };
  d.addEventListener('click',function(ev){
    try{
      var c=ev.target;
      if(!c||!c.closest)return;
      if(c.closest('.bouton,.scene'))fete();
      var b=c.closest('[data-boutique]');
      if(b){boutique(ev,b,b.getAttribute('data-boutique'));return;}
      if(c.closest('[data-copier]')){copier(d.getElementById('copier'));return;}
      if(c.closest('[data-fermer]'))fermer();
    }catch(e){}
  },false);
  d.addEventListener('keydown',function(ev){if(ev.key==='Escape')fermer();});
  w.addEventListener('pageshow',function(ev){if(ev.persisted)essai=false;});
})();`;

// ---------- The pages ----------

const attributsBoutique = (tel: 'iphone' | 'android') =>
  tel === 'iphone'
    ? `href="${APP_STORE}" data-lel="liens_app_store" data-boutique="app_store"`
    : `href="${GOOGLE_PLAY}" data-lel="liens_play" data-boutique="play"`;

// The gold burst under the finger when the button is tapped.
const PLUIE = `<span class="pluie" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => {
  const angle = (Math.PI * 2 * i) / 26;
  const x = Math.round(Math.cos(angle) * (96 + (i % 3) * 44));
  const y = Math.round(Math.sin(angle) * (70 + (i % 4) * 34) - 60);
  return `<i style="--x:${x}px;--y:${y}px"></i>`;
}).join('')}</span>`;

const bouton = (attributs: string, icone: string, titre: string, sous: string, classe = '') =>
  `<a class="bouton${classe}" ${attributs}><span class="reflet"></span>${classe ? '' : PLUIE}${icone}<span><b>${titre}</b><small>${sous}</small></span></a>`;

const boutonsKevin = (maintenant: number) =>
  `<nav class="kevin" aria-label="Kevin Trudeau">${
    maintenant < FORMATION_FIN
      ? `<a href="${FORMATION_KEVIN}" rel="noopener" data-lel="liens_formation_kevin">${LECTURE}<span><b>Formation gratuite de Kevin</b><small>Manifester le succès, jusqu’au 31 décembre</small></span></a>`
      : ''
  }<a href="${MENTORAT_KEVIN}" rel="noopener" data-lel="liens_mentorat_kevin">${EN_DIRECT}<span><b>Kevin Trudeau en direct, chaque mois</b><small>Il enseigne sur Zoom, puis il répond aux questions</small></span></a></nav>`;

const mesLivres = `<section class="livres"><h2 class="titre">Vos 3 livres dans l’appli</h2><ul>${LIVRES.map(
  (l) =>
    `<li><img src="${couverture(l.image)}" alt="" width="50" height="80"><span><b>${l.titre}</b>${l.texte}</span></li>`,
).join('')}</ul></section>`;

const etapes = (tel: Telephone) =>
  `<section class="etapes"><ol>${[
    tel === 'iphone'
      ? 'Dans l’App Store, touchez <b>« Obtenir »</b>'
      : tel === 'android'
        ? 'Dans Google Play, touchez <b>« Installer »</b>'
        : 'Installez <b>Lis et Lead</b> sur votre téléphone',
    'Ouvrez l’appli, inscrivez-vous',
    'Vos <b>3 livres</b> arrivent dans l’appli',
  ]
    .map((texte, i) => `<li><i>${i + 1}</i><span>${texte}</span></li>`)
    .join('')}</ol></section>`;

// The sheet shown when the store did not open: the search as it looks in the store.
const fiche = (tel: 'iphone' | 'android') => {
  const [magasin, installer] =
    tel === 'iphone' ? ['l’App Store', 'Obtenir'] : ['Google Play', 'Installer'];
  return `<div class="fiche" id="fiche" role="dialog" aria-modal="true" aria-labelledby="fiche-titre" hidden>
<button type="button" data-fermer aria-label="Fermer"></button>
<div><button type="button" class="croix" data-fermer aria-label="Fermer">×</button>
<h2 class="titre" id="fiche-titre">Ouvrez ${magasin} et cherchez « Lis et Lead »</h2>
<div class="recherche" data-copier><div class="barre">${LOUPE}<b>Lis et Lead</b></div>
<div class="trouve">${ICONE}<span><b>${NOM_BOUTIQUE}</b>Avec vos 3 livres</span><i>${installer}</i></div></div>
<button type="button" class="copier" id="copier" data-copier data-fait="Nom copié : collez-le dans ${magasin}">Copier le nom</button>
<a class="site" href="/" data-lel="liens_web">Ou lisez-les sur le site</a></div></div>`;
};

const TEXTES: Record<NomPage, { titre: string; description: string }> = {
  liens: {
    titre: 'Lis et Lead — trois livres offerts dans l’appli',
    description:
      '« Ça marche », « It Works » et « La formule de Kevin Trudeau », à lire ou à écouter en français dans l’appli Lis et Lead. Sur iPhone et sur Android.',
  },
  appli: {
    titre: 'L’appli Lis et Lead, sur iPhone et sur Android',
    description:
      'Installez Lis et Lead : vos trois livres offerts arrivent dès votre inscription, à lire ou à écouter en français.',
  },
};

export const pageAppli = ({ page, navigateur, maintenant, sonde }: Demande): string => {
  const tel = lireTelephone(navigateur);
  const tiktok = DANS_TIKTOK.test(navigateur);
  const { titre, description } = TEXTES[page];
  const ici = `https://lisetlead.com/${page}`;
  const liens = page === 'liens';
  const magasin = tel === 'iphone' ? 'l’App Store' : 'Google Play';

  // Where the gold button and the scene lead: see the top of this file.
  const but =
    liens && tiktok && tel !== 'autre'
      ? 'href="/appli" data-lel="liens_appli"'
      : tel === 'autre'
        ? 'href="#telecharger"'
        : attributsBoutique(tel);

  const h1 = liens
    ? '3 livres offerts <mark>dans l’appli</mark>'
    : 'Vos 3 livres sont <mark>dans l’appli</mark>';
  const sous =
    tel === 'autre'
      ? 'Installez Lis et Lead sur votre téléphone : <span>ils arrivent dès votre inscription.</span>'
      : liens
        ? `Installez Lis et Lead ${tel === 'iphone' ? 'depuis l’App Store' : 'depuis Google Play'} : <span>ils arrivent dès votre inscription.</span>`
        : `Touchez le bouton doré : ${magasin} s’ouvre.`;

  const action =
    tel === 'autre'
      ? `<div class="deux">${
          bouton(attributsBoutique('iphone'), POMME, 'App Store', 'Pour iPhone', ' noir') +
          bouton(attributsBoutique('android'), PLAY, 'Google Play', 'Pour Android', ' noir')
        }</div>`
      : liens
        ? bouton(
            but,
            tel === 'iphone' ? POMME : PLAY,
            'Recevoir mes 3 livres offerts',
            `Dans l’appli, sur ${magasin}`,
          )
        : bouton(
            but,
            tel === 'iphone' ? POMME : PLAY,
            `Ouvrir ${magasin}`,
            tel === 'iphone' ? 'Puis touchez « Obtenir »' : 'Puis touchez « Installer »',
          );

  // The other store, for a reader who has both phones. Not in TikTok, where it cannot open.
  const autre =
    tel === 'autre' || tiktok
      ? ''
      : tel === 'iphone'
        ? `<a ${attributsBoutique('android')}>Aussi sur Google Play, pour Android</a>`
        : `<a ${attributsBoutique('iphone')}>Aussi dans l’App Store, pour iPhone</a>`;

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<script>${sonde}</script>
<title>${titre}</title>
<meta name="description" content="${description}">
<meta name="robots" content="noindex, follow">
<meta name="google" content="notranslate">
<meta name="theme-color" content="#0b1120">
<meta name="apple-itunes-app" content="app-id=${APP_STORE_ID}">
<meta property="og:type" content="website">
<meta property="og:url" content="${ici}">
<meta property="og:title" content="${titre}">
<meta property="og:description" content="${description}">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="Lis et Lead">
<meta property="og:image" content="https://lisetlead.com/og-ouiread.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" as="font" type="font/woff2" href="/fonts/bricolage-800.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/fonts/dm-sans-400-800.woff2" crossorigin>
<style>${STYLE}</style>
</head>
<body>
${espaces(`<main>
<p class="marque"><img src="/images/appli/icone.webp" alt="" width="26" height="26">Lis et Lead</p>
${liens ? boutonsKevin(maintenant) : ''}
<h1>${h1}</h1>
<p class="sous">${sous}</p>
<div class="tableau"><span class="rayons"></span><a class="scene" ${but} aria-label="Recevoir mes 3 livres offerts dans l’appli">${scene(tel)}</a></div>
${liens ? mesLivres : etapes(tel)}
<p class="pied">${autre}<a href="/" data-lel="liens_web">Sans installer : lire sur le site</a></p>
<div class="action" id="telecharger">${action}<p class="gratuit">Inscription gratuite, sans carte bancaire</p></div>
</main>
${tel === 'autre' ? '' : fiche(tel)}`)}
<script>${COMPORTEMENT}</script>
</body>
</html>`;
};

/** The answer for a browser. Never kept: it depends on the phone and on the day. */
export const repondre = (page: NomPage, req: Request, sonde: string) =>
  new Response(
    pageAppli({
      page,
      navigateur: req.headers.get('user-agent') ?? '',
      maintenant: Date.now(),
      sonde,
    }),
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-cache',
        Vary: 'User-Agent',
      },
    },
  );
