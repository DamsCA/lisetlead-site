// The window that welcomes a visitor on lisetlead.com (« / » and /library).
//
// Owner's asks: a visitor lands in the app itself, then a window invites them to sign up with
// the gift books as the reason; they may close it and look around (23 Nov 2026). Since 31 Dec
// 2026 (« Oui, l'appli d'abord »), the phone app comes first in it: the scene of the links
// page (sceneAppli.ts) and one gold button to the store of the visitor's own phone. The
// sign-up on the site stays just below, in one row, one tap away: that is how most visitors
// sign up. A sheet they can close, never a full page about the app, which makes people leave.
//
// Its faces:
// - on a phone: the store itself, a plain link;
// - inside TikTok, whose browser does not open the stores: a plain link to /appli, which
//   TikTok hands over to the phone's own browser (pageAppli.ts);
// - inside TikTok, Instagram or Facebook: no Google button, nobody is signed in to Google
//   there (utils/appliHote.ts);
// - on a computer: a code to scan with the phone, which opens /appli there;
// - for a reader who just chose « lire sur le site » on /liens or /appli (« /?site »): the
//   sign-up on the site first, the app in a small line.
//
// Drawn by a script in the page's HTML (components/Providers.tsx), not by React: the site's
// own scripts take 12 seconds on a slow phone (measured 31 Dec 2026), and the window shows
// long before. Its links work at once. What needs the site waits for it, then
// library/components/InvitationInscription.tsx takes over: the sign-in with Apple or Google,
// and the welcome tour after « Plus tard ». Closed before that, the brand stays on screen
// until the library is there. In a shadow root, so that neither the site's styles nor these
// reach the other.

import { AUTH_OAUTH_PROVIDERS } from '@/services/features';
import {
  APP_STORE,
  bouton,
  couverture,
  DANS_TIKTOK,
  espaces,
  GOOGLE_PLAY,
  LIVRES,
  PLAY,
  POMME,
  scene,
  STYLE_BOUTON,
  STYLE_SCENE,
  type Telephone,
} from './sceneAppli';

const INSCRIPTION_EMAIL = '/auth?inscription=1';

// ---------- Drawings ----------

const GOOGLE = `<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3l5.7-5.6C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.7-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 8 3l5.7-5.6C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.7-.4-3.9z"/></svg>`;
const ENVELOPPE = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="5.4" width="18" height="13.2" rx="2.6"/><path d="M3.8 7.4l8.2 6 8.2-6" stroke-linecap="round"/></svg>`;

const TELEPHONE = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="6.2" y="2.6" width="11.6" height="18.8" rx="2.8"/><path d="M10.4 18.3h3.2" stroke-linecap="round"/></svg>`;

// The code to scan, https://lisetlead.com/appli?qr: 33 modules a side, a row a word, made with
// the highest correction (H), so that it still reads with the app's icon in the middle.
const LIGNES =
  '1fddfcb7f 10586cd41 175c25f5d 1741fd75d 174af085d 105647b41 1fd55557f 00192da00 075b866e7 1b8114ec9 1879fe8a2 131e1cd8c 0e5d42993 0004ff6c1 1558735ce 120473ca5 0067b723b 149f25b41 1acf8c816 0c2be2f5c 1adbd153b 1580a2901 13e88a91c 1622af92c 10d64b5fa 0018b7115 1fc40975a 10494731f 175348df3 175eff29a 1754f8ac8 10451b8ac 1fc3b8b0a';
const COTE = 33;
/** Left empty for the icon: from this module to this one, across and down. */
const CREUX = [12, 20] as const;
export const codeAScanner = () =>
  LIGNES.split(' ')
    .map((ligne, y) => {
      const modules = parseInt(ligne, 16).toString(2).padStart(COTE, '0');
      const vus =
        y < CREUX[0] || y > CREUX[1]
          ? modules
          : modules.slice(0, CREUX[0]) + '0'.repeat(9) + modules.slice(CREUX[1] + 1);
      return [...vus.matchAll(/1+/g)]
        .map((m) => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`)
        .join('');
    })
    .join('');

// ---------- What it says ----------

/** One way to sign up on the site: in the row its name alone, in full when the site comes first. */
const voie = (balise: 'a' | 'button', attributs: string, icone: string, nom: string, dit: string) =>
  `<${balise} class="voie" ${attributs}>${icone}<span class="court">${nom}</span><span class="long">${dit}</span></${balise}>`;

const voies = (tel: Telephone) => {
  const apple = voie(
    'button',
    'type="button" data-geste="apple" data-lel="invitation_apple"',
    POMME,
    'Apple',
    'Recevoir mes livres avec Apple',
  );
  const google = voie(
    'button',
    'type="button" data-si="google" data-geste="google" data-lel="invitation_google"',
    GOOGLE,
    'Google',
    'Recevoir mes livres avec Google',
  );
  const email = voie(
    'a',
    `href="${INSCRIPTION_EMAIL}" data-lel="invitation_email"`,
    ENVELOPPE,
    'E-mail',
    'Créer mon compte avec mon e-mail',
  );
  const avecApple = AUTH_OAUTH_PROVIDERS.includes('apple') ? apple : '';
  // Apple first on an iPhone, in Safari's Face ID; hardly anybody uses it on Android.
  return tel === 'iphone'
    ? avecApple + google + email
    : tel === 'android'
      ? google + email
      : google + avecApple + email;
};

/** All a visitor on this kind of phone may see; the script keeps what applies (data-si). */
export const contenuFenetre = (tel: Telephone) => {
  const ordinateur = tel === 'autre';
  const magasin = tel === 'iphone' ? 'l’App Store' : 'Google Play';
  const boutique =
    tel === 'iphone'
      ? `href="${APP_STORE}" data-lel="invitation_app_store" data-boutique="app_store"`
      : `href="${GOOGLE_PLAY}" data-lel="invitation_play" data-boutique="play"`;
  const versAppli = 'href="/appli" data-lel="invitation_page_appli"';
  const but = ordinateur ? versAppli : boutique;
  return (
    espaces(`<div class="fond" data-geste="fermer"></div>
<div class="haut"><p class="marque"><img src="/images/appli/icone.webp" alt="" width="36" height="36">Lis et Lead</p>
<p class="attente" role="status"><i></i>Votre bibliothèque s’ouvre…<a href="/library">Réessayer</a></p></div>
<div class="fenetre" role="dialog" aria-modal="true" aria-labelledby="titre" tabindex="-1">
<button type="button" class="croix" data-geste="fermer" aria-label="Fermer">×</button>
<div class="carte">
<div class="dit" data-si="appli"><h2 class="titre" id="titre">3 livres offerts <mark>dans l’appli</mark></h2>
<p class="sous">Installez l’appli gratuite Lis\u00a0et\u00a0Lead${ordinateur ? ' sur votre téléphone' : ''} : <span>ils arrivent dès votre inscription.</span></p></div>
<div class="dit" data-si="site"><h2 class="titre" id="titre">Vos 3 livres <mark>sur le site</mark></h2>
<p class="sous">Ils arrivent dès votre inscription. <span>Gratuit, sans carte bancaire.</span></p></div>
<a class="tableau" data-si="appli" ${but} tabindex="-1" aria-hidden="true"><span class="rayons"></span><span class="scene">${scene(tel)}</span></a>
<p class="eventail" data-si="site">${LIVRES.map(
      (l) =>
        `<img src="${couverture(l.image)}" alt="« ${l.titre} »" width="300" height="${l.image === 'guide-formule' ? 426 : 480}">`,
    ).join('')}</p>
${
  ordinateur
    ? `<div class="scan" data-si="appli"><span class="code"><svg viewBox="0 0 ${COTE} ${COTE}" role="img" aria-label="Code à scanner : lisetlead.com/appli" shape-rendering="crispEdges"><path d="${codeAScanner()}"/></svg><img src="/images/appli/icone.webp" alt="" width="96" height="96"></span><p><b>Scannez ce code avec l’appareil photo de votre téléphone</b>iPhone ou Android. Ou tapez <span>lisetlead.com/appli</span> dans son navigateur.</p></div>`
    : ''
}<div class="or" data-si="appli">${bouton(
      but,
      ordinateur ? TELEPHONE : tel === 'iphone' ? POMME : PLAY,
      'Recevoir mes 3 livres offerts',
      ordinateur ? 'Dans l’appli, sur votre téléphone' : `Dans l’appli, sur ${magasin}`,
    )}</div>
<p class="ou" data-si="appli">ou inscrivez-vous ${ordinateur ? 'sur cet ordinateur' : 'sur le site'} avec</p>
<div class="voies">${voies(tel)}</div>
<p class="plutot" data-si="site"><a ${but}>${ordinateur ? 'Ou dans l’appli, sur votre téléphone' : `Ou dans l’appli, sur ${magasin}`}</a></p>
<button type="button" class="plus-tard" data-geste="fermer">Plus tard, je visite d’abord</button>
</div></div>`)
      // Before the site's own scripts, which nobody waits for while the window is on screen.
      .replace(/<img /g, '<img fetchpriority="high" ')
  );
};

// ---------- Style ----------

const STYLE = `
:host{all:initial;position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;font-family:var(--corps);font-size:16px;line-height:1.4;color:#f3ecdd;transition:opacity .34s ease;--corps:"DM Sans Variable","DM Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--titre:"Bricolage Grotesque Variable",Bricolage,"DM Sans Variable",system-ui,sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%;-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
*{box-sizing:border-box;margin:0}
a{color:inherit;text-decoration:none}
button{margin:0;padding:0;border:0;font:inherit;color:inherit;background:none;cursor:pointer}
a:focus-visible,button:focus-visible{outline:3px solid #f3d48d;outline-offset:2px}

.fond{position:absolute;inset:0;touch-action:none;background:linear-gradient(rgba(9,14,28,.6),rgba(9,14,28,.82))}
.fond::before{content:"";position:absolute;inset:0;background:radial-gradient(120% 60% at 50% 0,#26438a 0,rgba(38,67,138,.55) 34%,rgba(38,67,138,0) 100%),#0b1120;opacity:0;transition:opacity .6s ease}
.haut{position:relative;flex:1 1 0;min-height:54px;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
.marque{display:flex;align-items:center;gap:10px;font:800 21px/1 var(--titre);letter-spacing:-.02em;opacity:0;transition:opacity .4s ease}
.marque img{width:36px;height:36px;border-radius:10px;box-shadow:0 0 0 1px rgba(243,236,221,.22)}
.attente{display:none;flex-direction:column;align-items:center;gap:14px;margin-top:22px;font-size:15px;color:rgba(243,236,221,.8)}
.attente i{width:132px;height:4px;border-radius:9px;overflow:hidden;background:rgba(243,236,221,.16)}
.attente i::before{content:"";display:block;width:44%;height:100%;border-radius:9px;background:#e8c06a;animation:avance 1.3s ease-in-out infinite}
.attente a{padding:6px 12px;font-size:14px;text-decoration:underline;text-underline-offset:3px;opacity:0;pointer-events:auto;animation:parait .4s 14s both}
:host(.attend) .fond::before,:host(.attend) .marque{opacity:1}
:host(.fermee) .fenetre{visibility:hidden;transform:translateY(102%);transition:transform .3s cubic-bezier(.5,0,.8,.4),visibility 0s .3s}
:host(.fermee) .haut{position:absolute;inset:0}
:host(.fermee.attend) .haut{animation:parait .5s .1s both}
:host(.fermee.attend) .attente{display:flex}
:host(.part){opacity:0;pointer-events:none}

.fenetre{position:relative;flex:none;display:flex;width:100%;max-width:29rem;max-height:calc(100% - 54px);margin:auto auto 0;outline:0;animation:monte .5s cubic-bezier(.2,.9,.25,1)}
.croix{position:absolute;right:10px;top:-48px;z-index:3;width:42px;height:42px;border-radius:50%;font:400 26px/1 var(--corps);color:#f3ecdd;background:rgba(243,236,221,.14)}
.carte{flex:1;min-width:0;overflow:auto;overscroll-behavior:contain;padding:19px 20px calc(7px + env(safe-area-inset-bottom));border-radius:30px 30px 0 0;text-align:center;background:radial-gradient(118% 300px at 50% 0,#2b4c9d 0,rgba(43,76,157,.5) 45%,rgba(43,76,157,0) 100%),#111a30;box-shadow:inset 0 1px 0 rgba(243,212,141,.42),0 -22px 60px -18px rgba(3,6,13,.8)}
.dit{position:relative;z-index:1}
.titre{font:800 clamp(20px,6.5vw,27px)/1.16 var(--titre);letter-spacing:-.025em;text-wrap:balance}
.titre mark{display:inline-block;padding:0 .22em .05em;border-radius:.18em;color:#101728;background:#e8c06a}
.sous{margin-top:7px;font-size:clamp(13.6px,3.75vw,15px);line-height:1.38;color:rgba(243,236,221,.86);text-wrap:balance}
.sous span{display:block}

.tableau{position:relative;display:block;height:33.8em;margin:-9em -20px -7px;padding-top:9em;overflow:hidden;font-size:clamp(4.2px,min(2.3vw,calc((100vh - 430px)/24.8)),9.6px);font-size:clamp(4.2px,min(2.3vw,calc((100svh - 350px)/24.8)),9.6px)}
.tableau::after{content:"";position:absolute;left:0;right:0;bottom:0;height:5.4em;background:linear-gradient(rgba(17,26,48,0),#111a30 92%);pointer-events:none}
${STYLE_SCENE}

.or{position:relative;z-index:1}
${STYLE_BOUTON}
.or .bouton{min-height:62px}

.ou{display:flex;align-items:center;gap:11px;margin:13px 0 9px;font-size:13px;line-height:1.3;color:rgba(243,236,221,.78)}
.ou::before,.ou::after{content:"";flex:1;height:1px;background:rgba(243,236,221,.2)}
.voies{display:flex;gap:8px}
.voie{position:relative;flex:1 1 0;min-width:0;display:flex;align-items:center;justify-content:center;gap:7px;min-height:47px;border-radius:15px;font:700 14.5px/1.1 var(--corps);background:rgba(255,255,255,.09);box-shadow:inset 0 0 0 1px rgba(243,236,221,.24)}
.voie:active{background:rgba(255,255,255,.17)}
.voie svg{flex:none;width:19px;height:19px}
.long{display:none}
.occupe{pointer-events:none}
.occupe svg{visibility:hidden}
.occupe::before{content:"";position:absolute;left:50%;top:50%;width:20px;height:20px;margin:-10px;border-radius:50%;border:2.5px solid currentColor;border-right-color:transparent;animation:tourne .8s linear infinite}
.occupe .court,.occupe .long{opacity:.25}
.plus-tard{min-height:40px;margin-top:3px;padding:0 16px;font:500 13.6px/1 var(--corps);color:rgba(243,236,221,.74)}

.eventail{display:flex;justify-content:center;margin:16px 0 20px}
.eventail img{width:86px;height:138px;object-fit:cover;border-radius:7px;box-shadow:0 0 0 1px rgba(243,212,141,.6),0 16px 28px -12px rgba(0,0,0,.7)}
.eventail img:first-child{transform:rotate(-7deg) translate(5px,6px)}
.eventail img:nth-child(2){position:relative;z-index:1}
.eventail img:last-child{transform:rotate(7deg) translate(-5px,6px)}
:host(.site) .voies{flex-direction:column}
:host(.site) .voie{flex:none;min-height:54px;border-radius:18px;font-size:clamp(13px,4.1vw,16px);gap:10px}
:host(.site) .voie:first-child{color:#101728;background:#e8c06a;box-shadow:0 12px 28px -14px rgba(232,192,106,.9)}
:host(.site) .court{display:none}
:host(.site) .long{display:inline}
.plutot{margin-top:12px;font-size:14px;color:rgba(243,236,221,.86)}
.plutot a{padding:4px 8px;text-decoration:underline;text-underline-offset:3px}

.scan{display:none}

@keyframes monte{from{opacity:0;transform:translateY(46px)}}
@keyframes avance{0%{transform:translateX(-110%)}100%{transform:translateX(240%)}}
@keyframes parait{from{opacity:0}to{opacity:1}}

@media (max-width:345px){.or .bouton{gap:10px;padding-left:13px}.or .bouton svg{width:26px;height:26px}.or .bouton b{font-size:15px}}
@media (max-height:600px){.eventail{margin:13px 0 15px}.eventail img{width:66px;height:106px}:host(.site) .voie{min-height:49px}}
@media (max-height:440px){.tableau{display:none}.or{margin-top:12px}}
@media (min-width:640px){
.haut{position:absolute;left:0;right:0;top:0;height:92px}
:host(.fermee) .haut{height:100%}
.fenetre{margin:auto;max-height:calc(100% - 32px)}
.carte{border-radius:30px;padding-bottom:12px}
.croix{top:9px;right:9px;width:36px;height:36px;font-size:23px}
.titre{font-size:25px}
.sous{font-size:15.5px}
.tableau{font-size:9.6px}
:host(.ordinateur) .sous span{display:inline}
:host(.ordinateur) .or{display:none}
:host(.ordinateur) .scan{display:flex;align-items:center;gap:18px;position:relative;margin-top:10px;text-align:left}
.code{position:relative;flex:none;width:148px;height:148px;padding:13px;border-radius:20px;background:#f3ecdd;box-shadow:0 0 0 1px rgba(243,212,141,.7),0 18px 34px -18px rgba(0,0,0,.8)}
.code svg{display:block;width:100%;height:100%;fill:#101728}
.code img{position:absolute;left:50%;top:50%;width:27px;height:27px;margin:-13.5px;border-radius:7px}
.scan p{font-size:14.5px;line-height:1.45;color:rgba(243,236,221,.8)}
.scan b{display:block;margin-bottom:5px;font-size:16.5px;line-height:1.3;color:#f3ecdd}
.scan p span{white-space:nowrap;font-weight:700;color:#f3d48d}
}
@media (min-width:700px) and (min-height:760px){
.fenetre{max-width:33rem}
.titre{font-size:29px}
.sous{font-size:17px}
.tableau{font-size:11px}
.or .bouton{min-height:70px}
.or .bouton b{font-size:20px}
.or .bouton small{font-size:15.5px}
.ou{font-size:14.5px}
.voie{min-height:52px;font-size:16px}
}
@media (min-width:640px) and (max-height:700px){.tableau{font-size:7.4px}}
@media (min-width:640px) and (max-height:620px){.tableau{font-size:5.4px}}
@media (min-width:900px) and (min-height:600px){
:host(.ordinateur) .fenetre{max-width:60rem;padding:0 20px}
:host(.ordinateur) .croix{top:14px;right:34px;width:40px;height:40px;font-size:26px}
:host(.ordinateur) .carte{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 27rem;column-gap:22px;align-content:center;min-height:33rem;padding:36px 0 22px 46px;overflow:hidden;text-align:left;background:radial-gradient(66% 104% at 76% 42%,#2b4c9d 0,rgba(43,76,157,.5) 46%,rgba(43,76,157,0) 100%),#111a30}
:host(.ordinateur) .carte>*{grid-column:1}
:host(.ordinateur) .titre{font-size:38px;line-height:1.1}
:host(.ordinateur) .sous{margin-top:12px;font-size:17px}
:host(.ordinateur) .scan{margin-top:24px}
:host(.ordinateur) .ou{margin:24px 0 12px}
:host(.ordinateur) .ou::before{display:none}
:host(.ordinateur) .plus-tard{justify-self:start;margin:8px 0 0 -16px}
:host(.ordinateur) .tableau{grid-column:2;grid-row:1 / span 6;height:auto;margin:-36px 0 -22px;padding-top:3.9em;overflow:visible;font-size:11px}
:host(.ordinateur) .tableau::after{display:none}
:host(.ordinateur) .plateau{top:-7em;width:53em;height:57em;margin-left:-26.5em;border:7em solid transparent;pointer-events:none;-webkit-mask-image:linear-gradient(#000 33.2em,transparent 48.7em);mask-image:linear-gradient(#000 33.2em,transparent 48.7em);-webkit-mask-origin:border-box;mask-origin:border-box}
:host(.ordinateur) .tableau .scene{height:100%}
:host(.ordinateur) .eventail{grid-column:2;grid-row:1 / span 5;align-self:center;margin:0}
:host(.ordinateur) .eventail img{width:124px;height:198px}
:host(.ordinateur.site) .carte{min-height:0;padding:46px 0 30px 46px}
:host(.ordinateur.site) .voies{margin-top:22px}
:host(.ordinateur.site) .carte>:not(.eventail){justify-self:start}
:host(.ordinateur.site) .voie{padding:0 26px}
:host(.ordinateur) .plutot{margin-left:-8px}
}
@media (prefers-reduced-motion:reduce){*,*::before,*::after,:host{animation:none!important;transition:none!important}.livre,.avis,.attente a{opacity:1}.magasin{display:none}.plateau{transform:perspective(75em) rotateY(-7deg) rotateX(2deg)}}
`;

// ---------- Behaviour ----------
//
// Plain ES5, for the oldest browsers inside other apps. utils/sondePage.ts, first in the page,
// lends window.__lelEnvoyer: it counts like utils/mesure.ts and leaves the owner's devices out.

export type GesteAccueil = 'fermer' | 'apple' | 'google';

/** window.__lelAccueil: the window, for library/components/InvitationInscription.tsx. */
export interface FenetreAccueil {
  ouverte: boolean;
  /** Closed by the visitor on this page. */
  fermee: boolean;
  /** Set by the site once it is there: what the script cannot do by itself. */
  agir: ((geste: GesteAccueil) => void) | null;
  /** A tap on Apple or Google made before that. */
  voulu: GesteAccueil | null;
  ouvrir: () => void;
  /** Takes it off the screen; the visitor did not close it. */
  retirer: () => void;
  /** The library is drawn: it shows behind the window. */
  arriver: () => void;
  /** Opens it for a visitor, when the page arrives. */
  accueillir: () => void;
}

declare global {
  interface Window {
    __lelAccueil?: FenetreAccueil;
    /** utils/sondePage.ts: sends one event, and the page is drawn. */
    __lelEnvoyer?: (evenement: string) => void;
    __lelVue?: boolean;
    /** The visit is counted already (components/MesureAudience.tsx). */
    __lelVueEnvoyee?: boolean;
  }
}

const dansUnScript = (valeur: unknown) => JSON.stringify(valeur).replace(/<\//g, '<\\/');

/** Defines window.__lelAccueil. Built when asked for: only the pages that need it carry it. */
export const scriptAccueil = () =>
  `(function(){
  var w=window,d=document,l=w.location,n=navigator,ua=n.userAgent||'';
  if(w.__lelAccueil||!d.documentElement.attachShadow)return;
  var HTML=${dansUnScript({
    iphone: contenuFenetre('iphone'),
    android: contenuFenetre('android'),
    autre: contenuFenetre('autre'),
  })};
  var STYLE=${dansUnScript(STYLE.replace(/\n/g, ''))};
  var FERMEE='lel-invitation-fermee',SITE='lel-prefere-le-site';
  var garder=function(c){try{sessionStorage.setItem(c,'1');}catch(e){}};
  var garde=function(c){try{return !!sessionStorage.getItem(c);}catch(e){return false;}};
  var envoyer=function(e){try{if(w.__lelEnvoyer)w.__lelEnvoyer(e);}catch(x){}};
  // An iPad says it is a Mac, one that can be touched.
  var tel=/iPhone|iPad|iPod/i.test(ua)||(/Macintosh/.test(ua)&&n.maxTouchPoints>1)?'iphone':/Android/i.test(ua)?'android':'autre';
  var tiktok=${DANS_TIKTOK}.test(ua),hote=tiktok||/Instagram|FBAN|FBAV|FB_IAB/i.test(ua);
  var racine=null,boite=null,prete=false,suivi=false,site=false;
  var A=w.__lelAccueil={ouverte:false,fermee:false,agir:null,voulu:null};

  var habiller=function(){
    if(racine)racine.className=(tel==='autre'?'ordinateur':tel)+(site?' site':'')+(prete?'':' attend')+(A.fermee?' fermee':'');
  };
  var partir=function(){
    var r=racine;
    if(!r)return;
    racine=boite=null;
    r.className+=' part';
    setTimeout(function(){if(r.parentNode)r.parentNode.removeChild(r);},360);
  };
  var fete=function(){
    var f=boite.querySelector('.fenetre');
    f.classList.remove('go');void f.offsetWidth;f.classList.add('go');
  };
  // Did the store come to the front?
  var suivre=function(nom){
    if(suivi)return;
    suivi=true;
    var parti=false;
    var part=function(){if(!parti){parti=true;envoyer('invitation_'+nom+'_parti');}};
    var siCachee=function(){if(d.visibilityState==='hidden')part();};
    d.addEventListener('visibilitychange',siCachee);
    w.addEventListener('pagehide',part);
    setTimeout(function(){
      suivi=false;
      d.removeEventListener('visibilitychange',siCachee);
      w.removeEventListener('pagehide',part);
    },4000);
  };
  var liberer=function(){
    if(!boite)return;
    var o=boite.querySelectorAll('.occupe');
    for(var i=0;i<o.length;i++)o[i].classList.remove('occupe');
  };
  var fermer=function(){
    if(!A.ouverte)return;
    A.ouverte=false;A.fermee=true;A.voulu=null;
    garder(FERMEE);
    envoyer('invitation_fermee');
    habiller();
    if(prete)partir();
    if(A.agir)A.agir('fermer');
  };
  var geste=function(nom,b){
    if(nom==='fermer'){fermer();return;}
    // Apple or Google: the site signs in, now or as soon as it is there.
    liberer();
    b.classList.add('occupe');
    setTimeout(liberer,20000);
    if(A.agir)A.agir(nom);else A.voulu=nom;
  };
  // An iPhone drops the click of a tap during which something else to touch appears in the page
  // (WebKit, ContentChangeObserver.cpp), and the site draws itself behind the window. When a finger
  // was lifted on a button and no click followed, the click is made here.
  var doigt=null,clics=0;
  var poser=function(c,ev){
    var p=ev.touches[0];
    c=c.closest('a,[data-geste]');
    doigt=c&&ev.touches.length===1?{c:c,x:p.clientX,y:p.clientY,t:Date.now(),n:clics}:null;
  };
  var lever=function(c,ev){
    var f=doigt,p=ev.changedTouches[0];
    doigt=null;
    if(!f||Date.now()-f.t>700||Math.abs(p.clientX-f.x)>12||Math.abs(p.clientY-f.y)>12)return;
    var refaire=function(){if(clics===f.n&&A.ouverte)f.c.click();};
    // Two frames more: a click held up by a page that was busy has come through by then. And a
    // frame, unlike a second delay, still counts as the reader's own tap, which the store needs.
    setTimeout(function(){
      requestAnimationFrame(function(){requestAnimationFrame(refaire);});
    },350);
  };
  var toucher=function(c){
    clics++;
    if(!A.ouverte)return;
    var b=c.closest('[data-lel]'),m=c.closest('[data-boutique]'),g=c.closest('[data-geste]');
    if(c.closest('.bouton,.tableau'))fete();
    if(b)envoyer(b.getAttribute('data-lel'));
    if(m)suivre(m.getAttribute('data-boutique'));
    if(g)geste(g.getAttribute('data-geste'),g);
  };
  // While the site starts, React stops every tap at the document (dispatchEvent, react-dom), for
  // seconds on a slow phone: the window listens above it. From there its host is the target.
  var ecouter=function(nom,faire){
    w.addEventListener(nom,function(ev){
      if(!racine||ev.target!==racine)return;
      var c=ev.composedPath()[0];
      if(c&&!c.closest)c=c.parentNode;
      if(c&&c.closest)faire(c,ev);
    },{capture:true,passive:true});
  };
  ecouter('click',toucher);
  ecouter('touchstart',poser);
  ecouter('touchend',lever);

  A.ouvrir=function(){
    if(A.ouverte)return;
    if(racine)partir();
    A.ouverte=true;A.fermee=false;
    site=garde(SITE);
    var m=d.createElement('template');
    m.innerHTML='<style>'+STYLE+'<\\/style>'+HTML[tel];
    var trier=function(choix,faire){
      var t=m.content.querySelectorAll(choix);
      for(var i=0;i<t.length;i++)faire(t[i]);
    };
    trier('[data-si]',function(e){
      var c=e.getAttribute('data-si');
      if(c==='site'?!site:c==='appli'?site:hote)e.parentNode.removeChild(e);
    });
    if(tiktok)trier('[data-boutique]',function(e){
      e.setAttribute('href','/appli');
      e.setAttribute('data-lel','invitation_page_appli');
      e.removeAttribute('data-boutique');
    });
    // Its own tag: React, which takes the page over later, passes over it.
    racine=d.createElement('lel-accueil');
    boite=racine.attachShadow({mode:'open'});
    boite.appendChild(d.importNode(m.content,true));
    habiller();
    d.body.appendChild(racine);
    // Read out as a dialog, and the next Tab starts there.
    try{boite.querySelector('.fenetre').focus({preventScroll:true});}catch(e){}
    var compter=function(){
      // Before the site is there, this is what the visitor sees of the page.
      if(!prete){w.__lelVue=true;w.__lelVueEnvoyee=true;envoyer('vue');}
      envoyer('invitation_vue');
      if(hote)envoyer('invitation_appli');
    };
    if(d.prerendering)d.addEventListener('prerenderingchange',compter,{once:true});else compter();
  };
  A.retirer=function(){A.ouverte=false;partir();};
  A.arriver=function(){
    prete=true;
    if(!A.ouverte){partir();return;}
    habiller();
    // Put back, should the page have been drawn again without it.
    if(!racine.parentNode)d.body.appendChild(racine);
  };
  A.accueillir=function(){
    try{
      if(!/^\\/(library\\/?)?$/.test(l.pathname)||garde(FERMEE))return;
      // Somebody sent here for one book, a catalogue or a file.
      if(/[?&](livre|opds|file)=/.test(l.search))return;
      if(localStorage.getItem('token')||localStorage.getItem('user'))return;
      for(var i=0;i<localStorage.length;i++)if(/^sb-.+-auth-token$/.test(localStorage.key(i)||''))return;
      A.ouvrir();
    }catch(e){}
  };
  if(/[?&]site(=|&|$)/.test(l.search))garder(SITE);
  w.addEventListener('keydown',function(ev){if(ev.key==='Escape')fermer();},true);
  w.addEventListener('pageshow',function(ev){if(ev.persisted)liberer();});
})();`.replace(/\n *(\/\/[^\n]*)?/g, '\n');

/** In the page's HTML: the window opens as soon as the page arrives. */
export const scriptDePage = () =>
  `${scriptAccueil()}window.__lelAccueil&&window.__lelAccueil.accueillir();`;

/**
 * The window's controls. Its script came with the page; after a navigation without a reload
 * (from the sign-up page, for instance), it runs now.
 */
export const fenetreAccueil = (): FenetreAccueil | null => {
  if (!window.__lelAccueil) new Function(scriptAccueil())();
  return window.__lelAccueil ?? null;
};
