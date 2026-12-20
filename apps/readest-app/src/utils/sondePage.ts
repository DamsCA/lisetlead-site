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
//   reloadOnOnline);
// - liens_app_store_parti, liens_app_store_bloque, liens_app_store_android:
//   what became of a tap on the App Store button of app/liens: the App Store
//   opened (the page went away), it did not (the help is shown), or the phone
//   is an Android;
// - liens_play_parti, liens_play_bloque, liens_play_ios: the same for its Google
//   Play button (live on Google Play since 20 Dec 2026), the wrong phone being an
//   iPhone.
//
// That App Store button (owner's go, 4 Dec 2026: « Oui, occupe-t'en »): TikTok's
// browser on an iPhone does not open App Store links. From 30 Nov to 3 Dec, the
// iPhones that tapped it in TikTok tapped again a second or two later, then took
// the web button; TikTok has blocked App Store links on creators' pages since
// March 2023. On Android the App Store is no use. So on Android the button says so
// at once (#lel-aide-android, which points to Google Play); elsewhere it opens the
// App Store as before, and if the page is still in front 1.5 s later, the page
// shows how to find the app in the App Store (#lel-aide-ios). No way around
// TikTok's block is tried. The Google Play button (owner's ask, 20 Dec 2026, once
// the app was on Google Play) works the same way: on an iPhone it points to the
// App Store (#lel-aide-play-ios), elsewhere it opens Google Play and, if the page
// is still in front 1.5 s later, shows how to find the app there (#lel-aide-play).
// Whether TikTok's browser on Android opens Google Play is not known yet: these
// events will say.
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
    try { if (localStorage.getItem('lel-moi') === '1') return; } catch (e) {}
    var connecte = false;
    try { connecte = !!localStorage.getItem('token'); } catch (e) {}
    var envoyer = function (evenement, chemin) {
      try {
        var corps = JSON.stringify({ e: evenement, p: chemin || l.pathname, r: document.referrer, c: connecte });
        if (navigator.sendBeacon && navigator.sendBeacon('/api/stats/evenement', corps)) return;
        if (window.fetch) fetch('/api/stats/evenement', { method: 'POST', body: corps, keepalive: true })['catch'](function () {});
      } catch (e) {}
    };
    // A tap on anything marked data-lel="<event>" (app/liens): counted from here, because a
    // script written inside a page's own content does not run (seen on 30 Nov 2026).
    document.addEventListener('click', function (ev) {
      try {
        var b = ev.target && ev.target.closest ? ev.target.closest('[data-lel]') : null;
        if (b) envoyer(b.getAttribute('data-lel'));
      } catch (e) {}
    }, true);
    // The App Store and Google Play buttons of app/liens (see the top of utils/sondePage.ts).
    var ua = navigator.userAgent || '';
    var android = /Android/i.test(ua);
    var pomme = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
    var essais = {};
    var dites = {};
    var montrer = function (id) {
      var aide = document.getElementById(id);
      if (aide) aide.hidden = false;
    };
    var boutique = function (ev, nom, mauvais, aideMauvais, aideBloque, evMauvais) {
      var dire = function (evenement) {
        if (dites[nom]) return;
        dites[nom] = true;
        envoyer(evenement);
      };
      if (mauvais) {
        ev.preventDefault();
        montrer(aideMauvais);
        dire(evMauvais);
        return;
      }
      if (essais[nom]) return;
      essais[nom] = true;
      var parti = false;
      var partir = function () {
        if (parti) return;
        parti = true;
        envoyer('liens_' + nom + '_parti');
      };
      var siCachee = function () {
        if (document.visibilityState === 'hidden') partir();
      };
      document.addEventListener('visibilitychange', siCachee);
      window.addEventListener('pagehide', partir);
      setTimeout(function () {
        essais[nom] = false;
        document.removeEventListener('visibilitychange', siCachee);
        window.removeEventListener('pagehide', partir);
        if (parti || document.visibilityState === 'hidden') return;
        montrer(aideBloque);
        dire('liens_' + nom + '_bloque');
      }, 1500);
    };
    document.addEventListener('click', function (ev) {
      try {
        if (!ev.target || !ev.target.closest) return;
        if (ev.target.closest('[data-lel-app-store]')) {
          boutique(ev, 'app_store', android, 'lel-aide-android', 'lel-aide-ios', 'liens_app_store_android');
        } else if (ev.target.closest('[data-lel-play]')) {
          boutique(ev, 'play', pomme, 'lel-aide-play-ios', 'lel-aide-play', 'liens_play_ios');
        }
      } catch (e) {}
    }, false);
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
