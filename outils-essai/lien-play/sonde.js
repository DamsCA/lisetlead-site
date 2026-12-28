(function () {
  try {
    var l = window.location;
    if (l.pathname.indexOf('/stats') === 0) return;
    if (l.pathname.indexOf('/auth') === 0 && /redirect=(%2F|\/)stats/i.test(l.search)) return;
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
    var tiktok = /musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua);
    var essais = {};
    var dites = {};
    var montrer = function (id) {
      var aide = document.getElementById(id);
      if (aide) aide.hidden = false;
    };
    var dire = function (nom, evenement) {
      if (dites[nom]) return;
      dites[nom] = true;
      envoyer(evenement);
    };
    var boutique = function (ev, nom, mauvais, aideMauvais, aideBloque, evMauvais) {
      if (mauvais) {
        ev.preventDefault();
        montrer(aideMauvais);
        dire(nom, evMauvais);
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
        dire(nom, 'liens_' + nom + '_bloque');
      }, 1500);
    };
    // The Google Play app first, then its web page.
    var appliPlay = function (ev, bouton) {
      ev.preventDefault();
      if (essais.play) return;
      essais.play = true;
      var page = bouton.href;
      var devant = document.hasFocus();
      // The page lost the focus: something in front of it is asking the reader.
      var question = function () { return devant && !document.hasFocus(); };
      var cadre = null;
      var fini = false;
      var finir = function (evenement) {
        if (fini) return;
        fini = true;
        envoyer(evenement);
      };
      var siCachee = function () {
        if (document.visibilityState === 'hidden') finir('liens_play_parti');
      };
      var siRemplacee = function () { finir('liens_play_web'); };
      document.addEventListener('visibilitychange', siCachee);
      window.addEventListener('pagehide', siRemplacee);
      bouton.style.opacity = '0.6';
      setTimeout(function () {
        if (fini || document.visibilityState === 'hidden' || question()) return;
        cadre = document.createElement('iframe');
        cadre.style.display = 'none';
        cadre.src = 'market://details' + page.slice(page.indexOf('?'));
        document.body.appendChild(cadre);
      }, 900);
      setTimeout(function () {
        essais.play = false;
        document.removeEventListener('visibilitychange', siCachee);
        window.removeEventListener('pagehide', siRemplacee);
        bouton.style.opacity = '';
        if (cadre && cadre.parentNode) cadre.parentNode.removeChild(cadre);
        if (fini || document.visibilityState === 'hidden') return;
        finir(question() ? 'liens_play_question' : 'liens_play_web');
        l.href = page;
        setTimeout(function () {
          if (document.visibilityState === 'hidden') return;
          montrer('lel-aide-play');
          dire('play', 'liens_play_bloque');
        }, 1500);
      }, 2000);
      l.href = 'intent://' + page.replace(/^https:\/\//, '') +
        '#Intent;scheme=https;action=android.intent.action.VIEW;package=com.android.vending;S.browser_fallback_url=' +
        encodeURIComponent(page) + ';end';
    };
    document.addEventListener('click', function (ev) {
      try {
        if (!ev.target || !ev.target.closest) return;
        if (ev.target.closest('[data-lel-app-store]')) {
          boutique(ev, 'app_store', android, 'lel-aide-android', 'lel-aide-ios', 'liens_app_store_android');
          return;
        }
        var play = ev.target.closest('[data-lel-play]');
        if (play && android && tiktok) appliPlay(ev, play);
        else if (play) boutique(ev, 'play', pomme, 'lel-aide-play-ios', 'lel-aide-play', 'liens_play_ios');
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
})();