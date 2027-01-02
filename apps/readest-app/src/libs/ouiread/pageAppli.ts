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
//
// While the reading challenge offers a month of Plus (libs/ouiread/defi.ts), /liens says
// what the stories say, under Kevin's button (owner's ask, 1 Jan 2027: « le lien qui est en
// bio, il faut qu'il soit cohérent avec la campagne. Kevin reste les boutons au-dessus. Mais
// en dessous, on doit voir la cohérence avec la campagne. Pour les applications »), with
// « tu », as on TikTok. From there the gold button leads to /appli?defi, which goes on with
// the same promise. Both are as usual again, by themselves, from the day when somebody new
// has too few days left to win.

import {
  avantLeDepart,
  enDate,
  JOURS_POUR_GAGNER,
  mancheDu,
  moisOffert,
  peutGagner,
  SEUIL_JOUR,
} from './defi';
import {
  APP_STORE,
  bouton,
  couverture,
  DANS_TIKTOK,
  espaces,
  GOOGLE_PLAY,
  ICONE,
  LIVRES,
  LOUPE,
  lireTelephone,
  NOM_BOUTIQUE,
  PLAY,
  POMME,
  scene,
  STYLE_BOUTON,
  STYLE_SCENE,
  SUR_LE_SITE,
  type Telephone,
} from './sceneAppli';

const APP_STORE_ID = '6839031055';

// Kevin's free training « How to Manifest Success » (owner's go, 18 Dec 2026). His affiliate
// link from the portal, tagged utm_source=tiktok so the portal shows where the sign-ups come
// from. The portal closes the page on 31 Dec 2026: the button goes away by itself then.
const FORMATION_KEVIN = 'https://freecallwithkevin.com/exclusive?ref=dv8x7b&utm_source=tiktok';
export const FORMATION_FIN = Date.parse('2026-12-31T20:00:00Z');

// Kevin Trudeau's monthly live call. Under the free training until that one closes, then
// alone at the top.
const MENTORAT_KEVIN = 'https://mentor.kevintrudeaufanclub.com/?ref=dv8x7b&utm_source=tiktok';

export type NomPage = 'liens' | 'appli';

export interface Demande {
  page: NomPage;
  /** The reader's browser, from the request. */
  navigateur: string;
  maintenant: number;
  /** utils/sondePage.ts, the counting script of every page of the site. */
  sonde: string;
  /** /appli opened from the challenge's page. */
  defi?: boolean;
}

/** The challenge these pages invite to: null when nobody new could win any more. */
const defiDu = (maintenant: number) => {
  const jour = new Date(maintenant).toISOString().slice(0, 10);
  const manche = mancheDu(jour);
  if (!moisOffert(manche) || !peutGagner(manche, jour)) return null;
  return {
    avant: avantLeDepart(manche, jour),
    debut: enDate(manche.debut),
    fin: enDate(manche.fin),
  };
};

// ---------- Drawings ----------

const LECTURE = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none"><circle cx="12" cy="12" r="9.2" stroke="currentColor" stroke-width="1.8"/><path d="M10 8.6v6.8l5.6-3.4L10 8.6z" fill="currentColor"/></svg>`;
const EN_DIRECT = `<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" fill="none"><rect x="2.8" y="6.2" width="12.6" height="11.6" rx="2.6" stroke="currentColor" stroke-width="1.8"/><path d="M15.4 10.6l5.8-3.2v9.2l-5.8-3.2" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7.4" cy="10.4" r="1.6" fill="currentColor"/></svg>`;

// ---------- Style ----------

const STYLE = `
@font-face{font-family:Bricolage;src:url(/fonts/bricolage-800.woff2) format("woff2");font-weight:800;font-display:swap}
@font-face{font-family:"DM Sans";src:url(/fonts/dm-sans-400-800.woff2) format("woff2-variations"),url(/fonts/dm-sans-400-800.woff2) format("woff2");font-weight:400 800;font-display:swap}
*{box-sizing:border-box;margin:0}
[hidden]{display:none!important}
html{background:#0b1120;-webkit-text-size-adjust:100%;text-size-adjust:100%;--titre:Bricolage,"DM Sans",system-ui,sans-serif}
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
${STYLE_SCENE}
.defi h1{font-size:clamp(27px,8.3vw,35px);line-height:1.1}
.defi h1 span{display:block;white-space:nowrap}
.defi .gratuit{text-wrap:balance}
.defi .tableau::after{height:3.6em}
.or{color:#f3d48d;font-weight:700}
.lot{position:relative;display:block;width:37em;height:26em;margin:0 auto;text-align:left}
.lot>*{position:absolute}
.carte{left:1.6em;top:4.6em;width:24em;height:15.4em;overflow:hidden;border:.25em solid #e8c06a;border-radius:1.9em;background:linear-gradient(135deg,#1c2b5c,#0f1836 58%,#26438a);box-shadow:0 2.4em 4.4em -1.4em rgba(0,0,0,.85),0 0 6em -1em rgba(232,192,106,.45);transform:rotate(-4deg);animation:flotte 5s ease-in-out infinite alternate}
.carte>*{position:absolute}
.carte img{left:1.5em;top:1.35em;width:3.4em;height:3.4em;border-radius:.9em}
.carte b{left:2.95em;top:1.02em;font:800 1.95em/1 var(--titre);white-space:nowrap;letter-spacing:-.02em}
.carte b i{font-style:normal;color:#f3d48d}
.carte strong{left:.34em;top:1.32em;font:800 4.7em/1 var(--titre);letter-spacing:-.03em;color:#f3d48d}
.carte small{left:1.06em;top:7.3em;font-size:1.62em;line-height:1;font-weight:800}
.carte u{inset:0;background:linear-gradient(105deg,rgba(255,255,255,0) 42%,rgba(255,255,255,.26) 50%,rgba(255,255,255,0) 58%);transform:translateX(-100%);animation:reflet 4.8s ease-in-out infinite}
.lot .porteur{right:.9em;top:.6em;width:10.6em;height:21.6em;filter:drop-shadow(0 0 .5em rgba(174,191,230,.7));transform-origin:50% 100%;animation:salue 5s ease-in-out infinite alternate}
@keyframes flotte{from{transform:rotate(-4.6deg) translateY(.25em)}to{transform:rotate(-3.2deg) translateY(-.35em)}}
@keyframes salue{from{transform:rotate(-1.6deg)}to{transform:rotate(2.2deg)}}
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
${STYLE_BOUTON}
.noir{color:#fff;background:#000;box-shadow:inset 0 0 0 1px rgba(255,255,255,.28)}
.noir .reflet{display:none}
.deux{display:grid;gap:10px}
.gratuit{margin-top:7px;font-size:12.5px;color:rgba(243,236,221,.62)}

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
  // Scanned on the home page of a computer (fenetreAccueil.ts).
  if(/[?&]qr(=|&|$)/.test(l.search))envoyer('appli_qr');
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

const boutonsKevin = (maintenant: number) =>
  `<nav class="kevin" aria-label="Kevin Trudeau">${
    maintenant < FORMATION_FIN
      ? `<a href="${FORMATION_KEVIN}" rel="noopener" data-lel="liens_formation_kevin">${LECTURE}<span><b>Formation gratuite de Kevin</b><small>Manifester le succès, jusqu’au 31 décembre</small></span></a>`
      : ''
  }<a href="${MENTORAT_KEVIN}" rel="noopener" data-lel="liens_mentorat_kevin">${EN_DIRECT}<span><b>Kevin Trudeau en direct, chaque mois</b><small>Il enseigne sur Zoom, puis il répond aux questions</small></span></a></nav>`;

/** What the two pages say of the same thing: as usual, and to those who come for the challenge. */
const VOUS = {
  livres: 'Vos 3 livres dans l’appli',
  livre: (l: (typeof LIVRES)[number]) => l.texte,
  toucher: 'touchez',
  installer: 'Installez <b>Lis et Lead</b> sur votre téléphone',
  ouvrir: 'Ouvrez l’appli, inscrivez-vous',
  chercher: (magasin: string) => `Ouvrez ${magasin} et cherchez « Lis et Lead »`,
  avec: 'Avec vos 3 livres',
  coller: 'collez-le',
  site: 'Ou lisez-les sur le site',
};
const TU: typeof VOUS = {
  livres: 'Tes 3 livres dans l’appli',
  livre: (l) => l.tu ?? l.texte,
  toucher: 'touche',
  installer: 'Installe <b>Lis et Lead</b> sur ton téléphone',
  ouvrir: 'Ouvre l’appli, inscris-toi',
  chercher: (magasin) => `Ouvre ${magasin} et cherche « Lis et Lead »`,
  avec: 'Avec tes 3 livres',
  coller: 'colle-le',
  site: 'Ou lis-les sur le site',
};

const mesLivres = (mots: typeof VOUS) =>
  `<section class="livres"><h2 class="titre">${mots.livres}</h2><ul>${LIVRES.map(
    (l) =>
      `<li><img src="${couverture(l.image)}" alt="" width="50" height="80"><span><b>${l.titre}</b>${mots.livre(l)}</span></li>`,
  ).join('')}</ul></section>`;

const etapes = (tel: Telephone, mots: typeof VOUS, fin: string) =>
  `<section class="etapes"><ol>${[
    tel === 'iphone'
      ? `Dans l’App Store, ${mots.toucher} <b>« Obtenir »</b>`
      : tel === 'android'
        ? `Dans Google Play, ${mots.toucher} <b>« Installer »</b>`
        : mots.installer,
    mots.ouvrir,
    fin,
  ]
    .map((texte, i) => `<li><i>${i + 1}</i><span>${texte}</span></li>`)
    .join('')}</ol></section>`;

/** What there is to win, as the stories show it. */
const LOT = `<span class="lot"><span class="carte"><img src="/images/appli/icone.webp" alt="" width="96" height="96"><b>Lis et Lead <i>Plus</i></b><strong>1 mois</strong><small>d’abonnement offert</small><u></u></span><img class="porteur" src="/images/appli/cadeau.webp" alt="" width="292" height="594"></span>`;

// The sheet shown when the store did not open: the search as it looks in the store.
const fiche = (tel: 'iphone' | 'android', mots: typeof VOUS) => {
  const [magasin, installer] =
    tel === 'iphone' ? ['l’App Store', 'Obtenir'] : ['Google Play', 'Installer'];
  return `<div class="fiche" id="fiche" role="dialog" aria-modal="true" aria-labelledby="fiche-titre" hidden>
<button type="button" data-fermer aria-label="Fermer"></button>
<div><button type="button" class="croix" data-fermer aria-label="Fermer">×</button>
<h2 class="titre" id="fiche-titre">${mots.chercher(magasin)}</h2>
<div class="recherche" data-copier><div class="barre">${LOUPE}<b>Lis et Lead</b></div>
<div class="trouve">${ICONE}<span><b>${NOM_BOUTIQUE}</b>${mots.avec}</span><i>${installer}</i></div></div>
<button type="button" class="copier" id="copier" data-copier data-fait="Nom copié : ${mots.coller} dans ${magasin}">Copier le nom</button>
<a class="site" href="${SUR_LE_SITE}" data-lel="liens_web">${mots.site}</a></div></div>`;
};

const TEXTES: Record<NomPage | 'defi', { titre: string; description: string }> = {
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
  defi: {
    titre: 'Défi lecture : gagne 1 mois de Lis et Lead Plus',
    description: `Lis ou écoute ${SEUIL_JOUR} minutes par jour, ${JOURS_POUR_GAGNER} jours dans le mois. Inscription gratuite, sans carte bancaire.`,
  },
};

export const pageAppli = ({
  page,
  navigateur,
  maintenant,
  sonde,
  defi: demande,
}: Demande): string => {
  const tel = lireTelephone(navigateur);
  const tiktok = DANS_TIKTOK.test(navigateur);
  const liens = page === 'liens';
  const defi = liens || demande ? defiDu(maintenant) : null;
  const mots = defi ? TU : VOUS;
  const { titre, description } = TEXTES[defi ? 'defi' : page];
  const ici = `https://lisetlead.com/${page}`;
  const magasin = tel === 'iphone' ? 'l’App Store' : 'Google Play';

  // Where the gold button and the scene lead: see the top of this file.
  const but =
    liens && tiktok && tel !== 'autre'
      ? `href="/appli${defi ? '?defi' : ''}" data-lel="liens_appli"`
      : tel === 'autre'
        ? 'href="#telecharger"'
        : attributsBoutique(tel);

  const h1 = defi
    ? liens
      ? 'Gagne 1 mois de <span>Lis et Lead Plus</span> <mark>offert</mark>'
      : 'Ton mois de Plus se gagne <mark>dans l’appli</mark>'
    : liens
      ? '3 livres offerts <mark>dans l’appli</mark>'
      : 'Vos 3 livres sont <mark>dans l’appli</mark>';
  const sous =
    defi && liens
      ? `Défi lecture : ${SEUIL_JOUR} minutes par jour, ${JOURS_POUR_GAGNER} jours. <span class="or">${
          defi.avant
            ? `Inscris-toi maintenant, départ le ${defi.debut}.`
            : 'C’est parti, inscris-toi maintenant.'
        }</span>`
      : defi
        ? tel === 'autre'
          ? 'Installe Lis et Lead sur ton téléphone, <span>et inscris-toi.</span>'
          : `Touche le bouton doré : ${magasin} s’ouvre.`
        : tel === 'autre'
          ? 'Installez Lis et Lead sur votre téléphone : <span>ils arrivent dès votre inscription.</span>'
          : liens
            ? `Installez Lis et Lead ${tel === 'iphone' ? 'depuis l’App Store' : 'depuis Google Play'} : <span>ils arrivent dès votre inscription.</span>`
            : `Touchez le bouton doré : ${magasin} s’ouvre.`;

  const pour = defi ? 'Je m’inscris sur' : 'Pour';
  const action =
    tel === 'autre'
      ? `<div class="deux">${
          bouton(attributsBoutique('iphone'), POMME, 'App Store', `${pour} iPhone`, ' noir') +
          bouton(attributsBoutique('android'), PLAY, 'Google Play', `${pour} Android`, ' noir')
        }</div>`
      : liens
        ? bouton(
            but,
            tel === 'iphone' ? POMME : PLAY,
            defi ? 'Je m’inscris' : 'Recevoir mes 3 livres offerts',
            `Dans l’appli, sur ${magasin}`,
          )
        : bouton(
            but,
            tel === 'iphone' ? POMME : PLAY,
            `Ouvrir ${magasin}`,
            `Puis ${mots.toucher} « ${tel === 'iphone' ? 'Obtenir' : 'Installer'} »`,
          );
  const derniere = defi
    ? `Lis ou écoute <b>${SEUIL_JOUR} minutes par jour</b>, ${JOURS_POUR_GAGNER} jours ${
        defi.avant ? `à partir du ${defi.debut}` : `d’ici le ${defi.fin}`
      }`
    : 'Vos <b>3 livres</b> arrivent dans l’appli';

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
<body${defi ? ' class="defi"' : ''}>
${espaces(`<main>
<p class="marque"><img src="/images/appli/icone.webp" alt="" width="26" height="26">Lis et Lead</p>
${liens ? boutonsKevin(maintenant) : ''}
<h1>${h1}</h1>
<p class="sous">${sous}</p>
<div class="tableau"><span class="rayons"></span>${
  defi
    ? `<a ${but} aria-label="Je m’inscris au défi lecture">${LOT}</a>`
    : `<a class="scene" ${but} aria-label="Recevoir mes 3 livres offerts dans l’appli">${scene(tel)}</a>`
}</div>
${liens ? mesLivres(mots) : etapes(tel, mots, derniere)}
<p class="pied">${autre}<a href="${SUR_LE_SITE}" data-lel="liens_web">Sans installer : lire sur le site</a>${
  defi ? '<a href="/defi/reglement">Règlement du défi</a>' : ''
}</p>
<div class="action" id="telecharger">${action}<p class="gratuit">Inscription gratuite, sans carte bancaire${
  defi ? '. Et tes 3 livres offerts arrivent avec.' : ''
}</p></div>
</main>
${tel === 'autre' ? '' : fiche(tel, mots)}`)}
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
      defi: new URL(req.url).searchParams.has('defi'),
    }),
    {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'private, no-cache',
        Vary: 'User-Agent',
      },
    },
  );
