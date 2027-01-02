// A small script that runs as soon as a page's HTML arrives, before any of the
// site's JavaScript (app/layout.tsx puts it first in <head>, web build only).
//
// Why (owner's ask, 30 Nov 2026: « c'est pas normal que je mets un lien et que la
// personne ne peut pas s'inscrire parce qu'il y a quelque chose qui est cassé »):
// inside TikTok's browser, most readers who tap « Créer mon compte avec mon
// e-mail » never show up on /auth, and none on an iPhone. The sign-up page draws
// nothing until its JavaScript has run (app/auth/page.tsx, isMounted), so a slow
// or failing script leaves a white page. These events say where it breaks:
//
// - page_ouverte: the HTML of /auth arrived (sent on /auth only, to keep the
//   volume and the /stats « derniers » list small);
// - page_rechargee, page_retour: any page loaded again by a reload or by the
//   back button (a reader leaving a white /auth comes back to the home page);
// - page_quittee_vide, page_cachee_vide: the reader left the page, or the app
//   was put away, before the page's JavaScript had run (MesureAudience sets
//   __lelVue once it has; until then /auth is a white page);
// - erreur_js: the first errors of the page (script, failed resource, promise),
//   with their message in « chemin » after « ! »;
// - retour_en_ligne: the phone got its connection back, which makes the
//   service worker's registration reload the page (next.config.mjs,
//   reloadOnOnline).
//
// It also counts the taps on anything marked data-lel="<event>" (libs/ouiread/pageAppli.ts,
// lisetlead.com/liens and /appli) and lends its sending to those pages (__lelEnvoyer).
//
// Comments inside SONDE_PAGE are sent with every page: keep them short there.
//
// Plain ES5, so that the oldest in-app browsers run it; same rules as
// utils/mesure.ts (never the owner's pages or devices, never throws).
export const SONDE_PAGE = `(function () {
  try {
    var l = window.location;
    if (l.pathname.indexOf('/stats') === 0) return;
    if (l.pathname.indexOf('/auth') === 0 && /redirect=(%2F|\\/)stats/i.test(l.search)) return;
    var muet = false;
    try { muet = localStorage.getItem('lel-moi') === '1'; } catch (e) {}
    var connecte = false;
    try { connecte = !!localStorage.getItem('token'); } catch (e) {}
    var envoyer = function (evenement, chemin) {
      if (muet) return;
      try {
        var corps = JSON.stringify({ e: evenement, p: chemin || l.pathname, r: document.referrer, c: connecte });
        if (navigator.sendBeacon && navigator.sendBeacon('/api/stats/evenement', corps)) return;
        if (window.fetch) fetch('/api/stats/evenement', { method: 'POST', body: corps, keepalive: true })['catch'](function () {});
      } catch (e) {}
    };
    window.__lelEnvoyer = envoyer;
    // A tap on anything marked data-lel="<event>".
    document.addEventListener('click', function (ev) {
      try {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-lel]') : null;
        if (b) envoyer(b.getAttribute('data-lel'));
      } catch (e) {}
    }, true);
    var sorte = 'navigate';
    try {
      var nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
      if (nav && nav.type) sorte = nav.type;
      else if (performance.navigation) sorte = ['navigate', 'reload', 'back_forward'][performance.navigation.type] || 'navigate';
    } catch (e) {}
    if (sorte === 'reload') envoyer('page_rechargee');
    else if (sorte === 'back_forward') envoyer('page_retour');
    else if (l.pathname.indexOf('/auth') === 0) envoyer('page_ouverte');
    var erreurs = 0;
    var erreur = function (texte) {
      if (erreurs >= 3) return;
      erreurs++;
      envoyer('erreur_js', l.pathname + ' ! ' + String(texte).replace(/[?#]/g, ' ').slice(0, 180));
    };
    window.addEventListener('error', function (ev) {
      try {
        var cible = ev && ev.target;
        if (cible && cible !== window && cible.tagName) {
          erreur('chargement ' + cible.tagName + ' ' + (cible.src || cible.href || ''));
          return;
        }
        erreur((ev && ev.message) + ' @' + String((ev && ev.filename) || '').split('/').pop() + ':' + (ev && ev.lineno));
      } catch (e) {}
    }, true);
    window.addEventListener('unhandledrejection', function (ev) {
      try {
        var raison = ev && ev.reason;
        erreur('promesse ' + ((raison && (raison.name ? raison.name + ': ' : '') + (raison.message || raison)) || ''));
      } catch (e) {}
    });
    window.addEventListener('online', function () { envoyer('retour_en_ligne'); });
    var quittee = false;
    var cachee = false;
    window.addEventListener('pagehide', function () {
      if (!window.__lelVue && !quittee) { quittee = true; envoyer('page_quittee_vide'); }
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && !window.__lelVue && !cachee) { cachee = true; envoyer('page_cachee_vide'); }
    });
  } catch (e) {}
})();`;
