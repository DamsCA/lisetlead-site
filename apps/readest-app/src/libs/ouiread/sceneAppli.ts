// What the pages that lead to the phone apps share: lisetlead.com/liens and /appli
// (pageAppli.ts), and the window that welcomes a visitor on the home page
// (fenetreAccueil.ts, 31 Dec 2026).
//
// The scene tells the offer without a word: the app's page in the store, a finger on
// « Obtenir », the app opens, the mascot's three books fly in. Under it, the one gold button
// leads to the store of the reader's own phone.
//
// Plain HTML and CSS, no React: these must show at once, before the site's own scripts. Each
// page gives the two typefaces it has, as --titre and --corps.

export const APP_STORE = 'https://apps.apple.com/app/lis-et-lead/id6839031055';
export const GOOGLE_PLAY = 'https://play.google.com/store/apps/details?id=com.lisetlead.app';
/** The home page, for a reader who chose the site over the app: its window says so too. */
export const SUR_LE_SITE = '/?site=1';
/** The name in both stores, as a reader sees it there. */
export const NOM_BOUTIQUE = 'Lis et Lead: lire à voix haute';

export type Telephone = 'iphone' | 'android' | 'autre';

export const lireTelephone = (navigateur: string): Telephone =>
  /iPhone|iPad|iPod/i.test(navigateur)
    ? 'iphone'
    : /Android/i.test(navigateur)
      ? 'android'
      : 'autre';

/** TikTok's own browser, the one that does not open the stores' addresses (pageAppli.ts). */
export const DANS_TIKTOK = /musical_ly|BytedanceWebview|TikTok|trill_/i;

/** French spacing: no line starts with « : », and the stores' names are never cut in two. */
export const espaces = (html: string) =>
  html
    .replace(/ ([:;!?»])/g, '\u00a0$1')
    .replace(/« /g, '«\u00a0')
    .replace(/App Store/g, 'App\u00a0Store')
    .replace(/Google Play/g, 'Google\u00a0Play');

// ---------- Drawings ----------

export const POMME = `<svg viewBox="0 0 384 512" width="26" height="26" aria-hidden="true" fill="currentColor"><path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z"/></svg>`;
export const PLAY = `<svg viewBox="0 0 512 512" width="24" height="24" aria-hidden="true" fill="currentColor"><path d="M325.3 234.3L104.6 13l280.8 161.2-60.1 60.1zM47 0C34 6.8 25.3 19.2 25.3 35.3v441.3c0 16.1 8.7 28.5 21.7 35.3l256.6-256L47 0zm425.2 225.6l-58.9-34.1-65.7 64.5 65.7 64.5 60.1-34.1c18-14.3 18-46.5-1.2-60.8zM104.6 499l280.8-161.2-60.1-60.1L104.6 499z"/></svg>`;
export const LOUPE = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none"><circle cx="10.5" cy="10.5" r="6.2" stroke="currentColor" stroke-width="2"/><path d="M15.2 15.2L20 20" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

// The gold seal, a star of 22 points: which store the app is in.
const pointsDuSceau = () =>
  Array.from({ length: 44 }, (_, i) => {
    const rayon = i % 2 ? 43.5 : 49;
    const angle = (Math.PI * i) / 22;
    return `${(50 + rayon * Math.cos(angle)).toFixed(1)},${(50 + rayon * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
const sceau = (tel: Telephone) =>
  `<span class="sceau"><svg viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="or" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe6b2"/><stop offset=".5" stop-color="#e8c06a"/><stop offset="1" stop-color="#c8963a"/></linearGradient></defs><polygon points="${pointsDuSceau()}" fill="url(#or) #e8c06a"/><circle cx="50" cy="50" r="38" fill="none" stroke="#101728" stroke-opacity=".3" stroke-width="1.2"/></svg><span>${
    tel === 'iphone'
      ? `${POMME}App Store`
      : tel === 'android'
        ? `${PLAY}Google<br>Play`
        : 'iPhone<br>et Android'
  }</span></span>`;

export const LIVRES: Array<{
  image: string;
  titre: string;
  court: string;
  texte: string;
  /** Said to those who are called « tu » (pageAppli.ts). */
  tu?: string;
}> = [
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
    tu: 'Le texte d’origine : l’appli te le traduit et te le lit en français.',
  },
  {
    image: 'guide-formule',
    titre: 'La formule de Kevin Trudeau',
    court: 'La formule',
    texte: 'Notre guide : 6 ingrédients de sa formule, avec l’exercice de chacun.',
  },
];

export const couverture = (nom: string) => `/images/appli/${nom}.webp`;
export const ICONE =
  '<img class="icone" src="/images/appli/icone.webp" alt="" width="96" height="96" decoding="async">';

// The scene, in a loop of 12 seconds: the app's page in the store, the finger on the button,
// the app opens on its empty shelf, the mascot's three books land there one after the other,
// and the phone says they have arrived. Its movements change opacity and transform only: the
// phone's graphics chip draws those, all in step. Anything else would be drawn by the page
// itself, and fall behind the books on a slow phone that is still loading.
export const scene = (tel: Telephone) => `<span class="plateau">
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

// The gold burst under the finger when the button is tapped.
const pluie = () =>
  `<span class="pluie" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => {
    const angle = (Math.PI * 2 * i) / 26;
    const x = Math.round(Math.cos(angle) * (96 + (i % 3) * 44));
    const y = Math.round(Math.sin(angle) * (70 + (i % 4) * 34) - 60);
    return `<i style="--x:${x}px;--y:${y}px"></i>`;
  }).join('')}</span>`;

/** The gold button. With a class of its own (« noir »), it is a plain one. */
export const bouton = (
  attributs: string,
  icone: string,
  titre: string,
  sous: string,
  classe = '',
) =>
  `<a class="bouton${classe}" ${attributs}><span class="reflet"></span>${classe ? '' : pluie()}${icone}<span><b>${titre}</b><small>${sous}</small></span></a>`;

// ---------- Style ----------

/** The scene, all sized in em: its container gives the size. */
export const STYLE_SCENE = `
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
.tete b{flex:1;font:800 1.8em/1 var(--titre);letter-spacing:-.03em}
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
.sceau>span{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font:800 1.24em/1.12 var(--titre);letter-spacing:-.02em;color:#101728}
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
`;

export const STYLE_BOUTON = `
.bouton{position:relative;display:flex;align-items:center;gap:13px;min-height:66px;padding:10px 14px 10px 17px;border-radius:21px;text-align:left;color:#101728;background:linear-gradient(100deg,#f8dfa3,#e8c06a 45%,#f3d48d);box-shadow:0 14px 34px -12px rgba(232,192,106,.85),inset 0 1px 0 rgba(255,255,255,.6);transition:transform .15s,opacity .2s}
.bouton:active{transform:scale(.97)}
.bouton>*{position:relative}
.reflet{position:absolute;inset:0;border-radius:inherit;overflow:hidden}
.reflet::before{content:"";position:absolute;inset:0;background:linear-gradient(105deg,rgba(255,255,255,0) 40%,rgba(255,255,255,.75) 50%,rgba(255,255,255,0) 60%);transform:translateX(-100%);animation:reflet 4.2s ease-in-out infinite}
.bouton svg{flex:none;width:30px;height:30px}
.bouton b,.bouton small{display:block}
.bouton b{font-size:clamp(16px,4.55vw,18.5px);line-height:1.2;letter-spacing:-.015em}
.bouton small{margin-top:2px;font-size:14px;font-weight:600;opacity:.8}
.pluie{position:absolute;left:50%;top:50%;width:0;height:0;pointer-events:none}
.pluie i{position:absolute;width:13px;height:13px;margin:-6px;border-radius:50% 0;background:#f3d48d;opacity:0}
.pluie i:nth-child(3n){background:#fff6df;width:8px;height:8px}
.pluie i:nth-child(3n+1){background:#d8453f}
.go .pluie i{animation:pluie .85s ease-out both}
@keyframes reflet{0%,55%{transform:translateX(-100%)}100%{transform:translateX(100%)}}
@keyframes pluie{0%{opacity:1;transform:translate(0,0) scale(.5)}100%{opacity:0;transform:translate(var(--x),var(--y)) rotate(200deg) scale(1.4)}}
`;
