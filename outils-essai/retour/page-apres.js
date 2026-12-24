(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __toBinary = Uint8Array.fromBase64 || /* @__PURE__ */ (() => {
    var table = new Uint8Array(128);
    for (var i = 0; i < 64; i++) table[i < 26 ? i + 65 : i < 52 ? i + 71 : i < 62 ? i - 4 : i * 4 - 205] = i;
    return (base64) => {
      var n = base64.length, bytes = new Uint8Array((n - (base64[n - 1] == "=") - (base64[n - 2] == "=")) * 3 / 4 | 0);
      for (var i2 = 0, j = 0; i2 < n; ) {
        var c0 = table[base64.charCodeAt(i2++)], c1 = table[base64.charCodeAt(i2++)];
        var c2 = table[base64.charCodeAt(i2++)], c3 = table[base64.charCodeAt(i2++)];
        bytes[j++] = c0 << 2 | c1 >> 4;
        bytes[j++] = c1 << 4 | c2 >> 2;
        bytes[j++] = c2 << 6 | c3;
      }
      return bytes;
    };
  })();

  // <define:process.env>
  var define_process_env_default;
  var init_define_process_env = __esm({
    "<define:process.env>"() {
      define_process_env_default = {};
    }
  });

  // doublure:@tauri-apps/plugin-http
  var plugin_http_exports = {};
  __export(plugin_http_exports, {
    fetch: () => fetch2
  });
  var fetch2;
  var init_plugin_http = __esm({
    "doublure:@tauri-apps/plugin-http"() {
      init_define_process_env();
      fetch2 = null;
    }
  });

  // page-retour.ts
  init_define_process_env();

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/mois/lecteurSeance.ts
  init_define_process_env();

  // ../../../../../Dev/readest-mois/apps/readest-app/src/libs/ouiread/mois/texte.ts
  init_define_process_env();
  var ROMAINS = { I: 1, V: 5, X: 10, L: 50 };
  var romain = (r) => [...r].reduce((somme, l, i) => {
    const v = ROMAINS[l];
    return somme + (v < (ROMAINS[r[i + 1] ?? ""] ?? 0) ? -v : v);
  }, 0);
  var dire = (texte, titre = false) => {
    const t = texte.replace(/[\u00a0\u202f]/g, " ").replace(
      /(le[cç]on|chapitre|partie)\s+([IVXL]+)\b/giu,
      (_, mot, r) => /^[IVXL]+$/.test(r) ? `${mot} ${romain(r)}` : `${mot} ${r}`
    ).replace(/\s*[–—]\s*/g, ", ").replace(/\.{3,}|…/g, "…").replace(/\s+/g, " ").trim();
    return titre && !/[.!?…:]$/.test(t) ? `${t}.` : t;
  };
  var lettres = (t) => t.match(/[\p{L}\p{N}]/gu)?.length ?? 0;
  var debutsPhrases = (unite, mots, duree) => {
    const tailles = unite.phrases.map((p) => lettres(dire(p.texte, p.titre)));
    const total = tailles.reduce((a, b) => a + b, 0) || 1;
    const totalMots = mots.reduce((a, [n]) => a + n, 0);
    const debuts = [];
    let avant = 0;
    let i = 0;
    let cumul = 0;
    for (const taille of tailles) {
      if (!totalMots) {
        debuts.push(avant / total * duree);
      } else {
        const cible = avant / total * totalMots - 1.5;
        while (i < mots.length - 1 && cumul < cible) cumul += mots[i++][0];
        debuts.push(Math.max(debuts[debuts.length - 1] ?? 0, mots[i][1]));
      }
      avant += taille;
    }
    if (debuts.length) debuts[0] = 0;
    return debuts;
  };
  var phraseA = (debuts, s) => {
    let i = 0;
    while (i + 1 < debuts.length && s >= debuts[i + 1] - 0.05) i++;
    return i;
  };
  var dureeEstimee = (unite) => unite.dit.length / 985 * 60;

  // ../../../../../Dev/readest-mois/apps/readest-app/src/utils/parole.ts
  init_define_process_env();

  // doublure:./misc
  init_define_process_env();
  var getOSPlatform = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "autre";

  // ../../../../../Dev/readest-mois/apps/readest-app/src/utils/parole.ts
  var donnerLaParole = (lit, attend) => {
    if (getOSPlatform() !== "ios") return;
    attend.muted = true;
    lit.muted = false;
  };
  var surDemande = (a) => {
    if (getOSPlatform() !== "ios") return;
    const { play, pause } = a;
    let demande = false;
    let arrete = false;
    a.play = () => {
      if (arrete && a.paused) pause.call(a);
      arrete = false;
      demande = true;
      return play.call(a);
    };
    a.pause = () => {
      demande = false;
      arrete = true;
      pause.call(a);
    };
    a.addEventListener("ended", () => {
      if (a.ended) demande = false;
    });
    a.addEventListener("play", () => {
      if (demande) return;
      a.pause();
      if (a.muted) a.currentTime = 0;
    });
  };
  var suivreLaFin = (a) => {
    if (getOSPlatform() !== "ios") return () => null;
    let depuis = 0;
    let s = 0;
    let vitesse = 1;
    const noter = () => {
      depuis = Date.now();
      s = a.currentTime;
      vitesse = a.playbackRate;
    };
    for (const e of ["play", "seeking", "ratechange"]) a.addEventListener(e, noter);
    return () => {
      const ecoute = (Date.now() - depuis) / 1e3;
      const atteint = s + ecoute * vitesse;
      return ecoute > 1 && a.duration - atteint > 2 ? atteint : null;
    };
  };

  // doublure:./voixSeance
  init_define_process_env();
  var PanneVoix = class extends Error {
    constructor(p) {
      super(p);
      this.panne = p;
    }
  };

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/mois/lecteurSeance.ts
  var SANS_REPONSE_MS = 8e3;
  var autre = (c) => c === 0 ? 1 : 0;
  var LecteurSeance = class {
    #unites;
    #charger;
    #dire;
    #platines;
    /** Which recording each element holds; -1 for none. */
    #pose = [-1, -1];
    #urls = [null, null];
    #cote = 0;
    #unite = 0;
    #s = 0;
    #phase = "pause";
    #panne = null;
    /** The reader wants to hear: kept through the loading between two recordings. */
    #voulu = false;
    /** The sound was asked for since the last jump: a pause has nothing left to wait for. */
    #lance = false;
    /** The recording whose missing end was already asked for again; -1 for none. */
    #repris = -1;
    /** A jump makes everything started before it void. */
    #jeton = 0;
    #vitesse = 1;
    #durees;
    #debuts;
    /** Index of each recording's first sentence over the session. */
    #premiere;
    constructor(unites, charger, dire3) {
      this.#unites = unites;
      this.#charger = charger;
      this.#dire = dire3;
      this.#durees = unites.map(dureeEstimee);
      this.#debuts = unites.map((u, i) => debutsPhrases(u, [], this.#durees[i]));
      let n = 0;
      this.#premiere = unites.map((u) => {
        const avant = n;
        n += u.phrases.length;
        return avant;
      });
      this.#platines = [this.#platine(0), this.#platine(1)];
      this.#tour(0);
    }
    /** The element that reads from now on; the other one waits. */
    #tour(cote) {
      this.#cote = cote;
      donnerLaParole(this.#platines[cote], this.#platines[autre(cote)]);
    }
    #platine(cote) {
      const a = new Audio();
      a.preload = "auto";
      a.setAttribute("x-webkit-airplay", "deny");
      surDemande(a);
      a.addEventListener("timeupdate", () => {
        if (cote !== this.#cote || this.#phase !== "lecture") return;
        this.#s = a.currentTime;
        this.#annoncer();
      });
      a.addEventListener("playing", () => {
        if (cote !== this.#cote) return;
        if (!this.#voulu) {
          if (a.paused) return;
          this.#voulu = true;
        }
        this.#passer("lecture");
      });
      a.addEventListener("pause", () => {
        if (cote !== this.#cote || this.#phase !== "lecture" || a.ended) return;
        this.#voulu = false;
        this.#passer("pause");
      });
      const finReelle = suivreLaFin(a);
      a.addEventListener("ended", () => {
        if (cote !== this.#cote || !this.#voulu) return;
        const atteint = finReelle();
        if (atteint !== null && this.#repris !== this.#unite) {
          this.#repris = this.#unite;
          void this.aller(this.#unite, Math.max(0, atteint - 1));
        } else this.#suivante();
      });
      a.addEventListener("error", () => {
        if (!a.src) return;
        this.#pose[cote] = -1;
        if (cote === this.#cote && this.#phase === "lecture") void this.aller(this.#unite, this.#s);
      });
      return a;
    }
    get instant() {
      const avant = this.#durees.slice(0, this.#unite).reduce((a, b) => a + b, 0);
      const total = this.#durees.reduce((a, b) => a + b, 0);
      return {
        phase: this.#phase,
        unite: this.#unite,
        s: this.#s,
        phrase: (this.#premiere[this.#unite] ?? 0) + phraseA(this.#debuts[this.#unite] ?? [0], this.#s),
        ecoule: this.#phase === "fin" ? total : Math.min(total, avant + this.#s),
        total,
        panne: this.#panne
      };
    }
    #annoncer() {
      this.#dire(this.instant);
    }
    #passer(phase2, panne = null) {
      this.#phase = phase2;
      this.#panne = panne;
      this.#annoncer();
    }
    /** The true length of a recording, known once it is fetched. */
    noterDuree(index, duree) {
      if (this.#durees[index] === void 0 || !(duree > 0)) return;
      this.#durees[index] = duree;
      this.#annoncer();
    }
    /** Puts a recording on an element. False when a jump made it void meanwhile. */
    async #poser(index, cote, jeton) {
      if (this.#pose[cote] === index) return true;
      const morceau = await this.#charger(index);
      if (jeton !== this.#jeton) return false;
      this.#durees[index] = morceau.duree;
      this.#debuts[index] = debutsPhrases(this.#unites[index], morceau.mots, morceau.duree);
      const ancienne = this.#urls[cote];
      const url = URL.createObjectURL(new Blob([morceau.octets], { type: "audio/mpeg" }));
      this.#urls[cote] = url;
      this.#pose[cote] = index;
      const a = this.#platines[cote];
      a.src = url;
      a.defaultPlaybackRate = this.#vitesse;
      a.playbackRate = this.#vitesse;
      a.load();
      if (ancienne) URL.revokeObjectURL(ancienne);
      return true;
    }
    async #lancer(cote, jeton) {
      const a = this.#platines[cote];
      a.playbackRate = this.#vitesse;
      this.#lance = true;
      const rendre = () => {
        if (jeton !== this.#jeton || !this.#voulu) return;
        this.#voulu = false;
        this.#passer("pause");
      };
      const attente = setTimeout(rendre, SANS_REPONSE_MS);
      try {
        await a.play();
      } catch (e) {
        if (jeton !== this.#jeton || !this.#voulu) return;
        this.#voulu = false;
        this.#passer("pause");
        if (e?.name === "NotSupportedError") this.#pose[cote] = -1;
      } finally {
        clearTimeout(attente);
      }
    }
    #preparerSuite(jeton) {
      const i = this.#unite + 1;
      if (i >= this.#unites.length) return;
      const cote = autre(this.#cote);
      const a = this.#platines[cote];
      if (this.#pose[cote] === i && a.currentTime) a.currentTime = 0;
      void this.#poser(i, cote, jeton).catch(() => {
      });
    }
    #suivante() {
      this.#repris = -1;
      const i = this.#unite + 1;
      if (i >= this.#unites.length) {
        this.#voulu = false;
        this.#s = this.#durees[this.#unite];
        this.#passer("fin");
        return;
      }
      const cote = autre(this.#cote);
      if (this.#pose[cote] !== i) {
        void this.aller(i, 0);
        return;
      }
      const jeton = ++this.#jeton;
      this.#tour(cote);
      this.#unite = i;
      this.#s = 0;
      void this.#lancer(cote, jeton);
      this.#annoncer();
      this.#preparerSuite(jeton);
    }
    /** Goes to a second of a recording, or to one of its sentences, and plays it if the reader was listening. */
    async aller(unite, s = 0, phrase = 0) {
      const jeton = ++this.#jeton;
      this.#phase = "charge";
      this.#lance = false;
      this.#panne = null;
      for (const a2 of this.#platines) a2.pause();
      this.#unite = Math.max(0, Math.min(unite, this.#unites.length - 1));
      this.#s = Math.max(0, phrase && this.#debuts[this.#unite][phrase] || s);
      this.#annoncer();
      const tenu = this.#pose.indexOf(this.#unite);
      const cote = tenu === -1 ? this.#cote : tenu;
      try {
        if (!await this.#poser(this.#unite, cote, jeton)) return;
      } catch (e) {
        if (jeton !== this.#jeton) return;
        this.#voulu = false;
        this.#passer("panne", e instanceof PanneVoix ? e.panne : "reseau");
        return;
      }
      this.#tour(cote);
      if (phrase) this.#s = this.#debuts[this.#unite][phrase] ?? this.#s;
      const a = this.#platines[cote];
      if (a.readyState < 1) {
        await new Promise((oui) => {
          const t = setTimeout(oui, 3e3);
          a.addEventListener(
            "loadedmetadata",
            () => {
              clearTimeout(t);
              oui();
            },
            { once: true }
          );
        });
        if (jeton !== this.#jeton) return;
      }
      if (Number.isFinite(a.duration) && a.duration > 0) this.#durees[this.#unite] = a.duration;
      this.#s = Math.min(this.#s, Math.max(0, this.#durees[this.#unite] - 0.3));
      if (Math.abs(a.currentTime - this.#s) > 0.05) a.currentTime = this.#s;
      this.#preparerSuite(jeton);
      if (this.#voulu) await this.#lancer(cote, jeton);
      else this.#passer("pause");
    }
    jouer() {
      this.#voulu = true;
      if (this.#phase === "lecture" || this.#phase === "charge") return;
      if (this.#phase === "fin") void this.aller(0, 0);
      else if (this.#phase === "pause" && this.#pose[this.#cote] === this.#unite) {
        void this.#lancer(this.#cote, this.#jeton);
      } else {
        const phrase = phraseA(this.#debuts[this.#unite], this.#s);
        void this.aller(this.#unite, this.#s, phrase);
      }
    }
    pause() {
      this.#voulu = false;
      const enCharge = this.#phase === "charge";
      for (const a of this.#platines) a.pause();
      if (this.#phase === "lecture" || enCharge) {
        this.#passer(enCharge && !this.#lance ? "charge" : "pause");
      }
    }
    basculer() {
      if (this.#voulu && this.#phase !== "pause") this.pause();
      else this.jouer();
    }
    /** Is the reader listening, or waiting for the voice? */
    get ecoute() {
      return this.#voulu;
    }
    /** A number of seconds back or forward, across recordings. */
    decaler(delta) {
      this.allerSeconde(this.instant.ecoule + delta);
    }
    /** A second of the whole session. */
    allerSeconde(seconde) {
      let reste = Math.max(0, seconde);
      let i = 0;
      while (i < this.#unites.length - 1 && reste >= this.#durees[i]) reste -= this.#durees[i++];
      if (i === this.#unite && this.#pose[this.#cote] === i && this.#phase !== "charge") {
        this.#s = Math.min(reste, Math.max(0, this.#durees[i] - 0.3));
        this.#platines[this.#cote].currentTime = this.#s;
        if (this.#phase === "fin") this.#passer("pause");
        else this.#annoncer();
      } else void this.aller(i, reste);
    }
    /** The start of a sentence, counted over the session, and plays from there. */
    allerPhrase(phrase) {
      let i = this.#premiere.length - 1;
      while (i > 0 && this.#premiere[i] > phrase) i--;
      this.#voulu = true;
      void this.aller(i, 0, phrase - this.#premiere[i]);
    }
    set vitesse(v) {
      this.#vitesse = v;
      for (const a of this.#platines) {
        a.defaultPlaybackRate = v;
        a.playbackRate = v;
      }
    }
    detruire() {
      this.#jeton++;
      this.#voulu = false;
      this.#dire = () => {
      };
      this.#platines.forEach((a, i) => {
        a.pause();
        a.removeAttribute("src");
        a.load();
        const url = this.#urls[i];
        if (url) URL.revokeObjectURL(url);
      });
      this.#urls = [null, null];
      this.#pose = [-1, -1];
    }
  };

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/mois/ecranVerrouille.ts
  init_define_process_env();

  // doublure:@/libs/mediaSession
  init_define_process_env();
  var TauriMediaSession = class {
  };
  var getMediaSession = () => navigator.mediaSession;

  // doublure:@/utils/bridge
  init_define_process_env();
  var invokeUseBackgroundAudio = async (d) => {
    window.webkit.messageHandlers.pont.postMessage("garde " + JSON.stringify(d));
  };

  // doublure:@/utils/image
  init_define_process_env();
  var fetchImageAsBase64 = async () => "";

  // doublure:@/utils/misc
  init_define_process_env();
  var getUserLocale = () => "fr";
  var getOSPlatform2 = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "autre";

  // ../../../../../Dev/readest-mois/apps/readest-app/src/utils/silence.ts
  init_define_process_env();

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/tts/TTSData.ts
  init_define_process_env();
  var SILENCE_DATA = "data:audio/mp3;base64,//MkxAAHiAICWABElBeKPL/RANb2w+yiT1g/gTok//lP/W/l3h8QO/OCdCqCW2Cw//MkxAQHkAIWUAhEmAQXWUOFW2dxPu//9mr60ElY5sseQ+xxesmHKtZr7bsqqX2L//MkxAgFwAYiQAhEAC2hq22d3///9FTV6tA36JdgBJoOGgc+7qvqej5Zu7/7uI9l//MkxBQHAAYi8AhEAO193vt9KGOq+6qcT7hhfN5FTInmwk8RkqKImTM55pRQHQSq//MkxBsGkgoIAABHhTACIJLf99nVI///yuW1uBqWfEu7CgNPWGpUadBmZ////4sL//MkxCMHMAH9iABEmAsKioqKigsLCwtVTEFNRTMuOTkuNVVVVVVVVVVVVVVVVVVV//MkxCkECAUYCAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";

  // ../../../../../Dev/readest-mois/apps/readest-app/src/utils/silence.ts
  var silenceDuneMinute = () => {
    const hz = 8e3;
    const donnees = 60 * hz;
    const octets = new Uint8Array(44 + donnees).fill(128);
    const vue = new DataView(octets.buffer);
    const mot = (place, texte) => {
      for (let i = 0; i < texte.length; i++) octets[place + i] = texte.charCodeAt(i);
    };
    mot(0, "RIFF");
    vue.setUint32(4, 36 + donnees, true);
    mot(8, "WAVEfmt ");
    vue.setUint32(16, 16, true);
    vue.setUint16(20, 1, true);
    vue.setUint16(22, 1, true);
    vue.setUint32(24, hz, true);
    vue.setUint32(28, hz, true);
    vue.setUint16(32, 1, true);
    vue.setUint16(34, 8, true);
    mot(36, "data");
    vue.setUint32(40, donnees, true);
    return new Blob([octets], { type: "audio/wav" });
  };
  var annoncer = (type) => {
    const son = navigator.audioSession;
    if (son) son.type = type;
  };
  var ouvrirSilence = () => {
    annoncer("playback");
    const silence = document.createElement("audio");
    silence.setAttribute("x-webkit-airplay", "deny");
    silence.preload = "auto";
    silence.loop = true;
    surDemande(silence);
    if (getOSPlatform() !== "ios") {
      silence.src = SILENCE_DATA;
      return silence;
    }
    const url = URL.createObjectURL(silenceDuneMinute());
    silence.src = url;
    silence.addEventListener("error", () => {
      if (silence.src !== url) return;
      URL.revokeObjectURL(url);
      silence.src = SILENCE_DATA;
      void silence.play().catch(() => {
      });
    });
    return silence;
  };
  var fermerSilence = (silence) => {
    const url = silence.src;
    silence.pause();
    silence.removeAttribute("src");
    silence.load();
    if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    annoncer("auto");
  };

  // doublure:@/services/environment
  init_define_process_env();
  var isTauriAppPlatform = () => true;
  var getAPIBaseUrl = () => "https://essai.invalid/api";

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/mois/ecranVerrouille.ts
  var ATTENTE_MS = 800;
  var SANS_REPONSE_MS2 = 1500;
  var auPlus = (faire, ms) => Promise.race([faire.catch(() => {
  }), new Promise((oui) => setTimeout(oui, ms))]);
  var suite = Promise.resolve();
  var aLaSuite = (faire) => {
    suite = auPlus(suite.then(faire), SANS_REPONSE_MS2);
    return suite;
  };
  var EcranVerrouille = class {
    #session = null;
    #silence = null;
    #ouvert = false;
    /** An iPhone that keeps the app awake for the voice (native: SoundKeeper.swift). */
    #garde = false;
    #lit = true;
    /** The phone is set: only then may it hear about the playback. */
    #pret = false;
    #dernier = null;
    #titre;
    #commandes;
    constructor(titre, commandes) {
      this.#titre = titre;
      this.#commandes = commandes;
    }
    /**
     * At the first « play ». Resolves when the voice may start: the phone is set
     * first and the voice comes after, in the reader's order (useTTSControl.ts).
     */
    async ouvrir() {
      if (this.#ouvert) return;
      this.#ouvert = true;
      await auPlus(
        aLaSuite(() => this.#preparer()),
        ATTENTE_MS
      );
    }
    async #preparer() {
      if (!this.#ouvert) return;
      if (isTauriAppPlatform()) {
        if (getOSPlatform2() === "ios") {
          await invokeUseBackgroundAudio({ enabled: true }).catch(() => {
          });
          if (!this.#ouvert) return;
          this.#garde = true;
        }
        this.#silence = ouvrirSilence();
        void this.#silence.play().catch(() => {
        });
        if (this.#dernier) this.#garder(this.#dernier[0]);
      }
      const session = getMediaSession();
      if (!session) return;
      this.#session = session;
      const { jouer, pause, reculer, avancer } = this.#commandes;
      const actions = [
        ["play", jouer],
        ["pause", pause],
        ["seekbackward", reculer],
        ["seekforward", avancer],
        ["previoustrack", reculer],
        ["nexttrack", avancer]
      ];
      for (const [action, faire] of actions) {
        try {
          session.setActionHandler(action, faire);
        } catch {
        }
      }
      if (session instanceof TauriMediaSession) {
        await session.setActive({
          active: true,
          keepAppInForeground: false,
          notificationTitle: this.#titre.title,
          notificationText: this.#titre.album,
          foregroundServiceTitle: this.#titre.title,
          foregroundServiceText: this.#titre.album,
          pagePlaysAudio: true
        });
        void this.#montrerTitre(session);
      }
      this.#pret = true;
      if (this.#dernier) this.dire(...this.#dernier);
    }
    async #montrerTitre(session) {
      const artwork = await fetchImageAsBase64(this.#titre.artwork).catch(() => "");
      if (this.#ouvert) await session.updateMetadata({ ...this.#titre, artwork });
    }
    /**
     * The iPhone stays awake for a voice that reads, not for one paused long ago. And the
     * silence stops with the voice: left alone, it is a sound that plays, and the locked
     * screen's button said « pause » again, ten seconds into a pause, to nobody.
     */
    #garder(lit) {
      if (!this.#garde || lit === this.#lit) return;
      this.#lit = lit;
      void invokeUseBackgroundAudio({ enabled: true, reading: lit }).catch(() => {
      });
      if (lit) void this.#silence?.play().catch(() => {
      });
      else this.#silence?.pause();
    }
    dire(...etat) {
      if (!this.#ouvert) return;
      this.#dernier = etat;
      this.#garder(etat[0]);
      const session = this.#session;
      if (!session || !this.#pret) return;
      const [lecture, position, duree, vitesse] = etat;
      if (session instanceof TauriMediaSession) {
        void session.updatePlaybackState({
          playing: lecture,
          position: Math.round(position * 1e3),
          duration: Math.round(duree * 1e3)
        });
        return;
      }
      if (!session.metadata) {
        const { title, artist, album, artwork } = this.#titre;
        session.metadata = new MediaMetadata({ title, artist, album, artwork: [{ src: artwork }] });
      }
      session.playbackState = lecture ? "playing" : "paused";
      try {
        session.setPositionState?.({
          duration: Math.max(duree, position),
          position,
          playbackRate: vitesse
        });
      } catch {
      }
    }
    async fermer() {
      if (!this.#ouvert) return;
      this.#ouvert = false;
      this.#garde = false;
      this.#lit = true;
      if (this.#silence) fermerSilence(this.#silence);
      this.#silence = null;
      await aLaSuite(() => this.#rendre());
    }
    async #rendre() {
      const session = this.#session;
      this.#session = null;
      this.#pret = false;
      this.#dernier = null;
      if (session instanceof TauriMediaSession) {
        await session.setActive({ active: false, keepAppInForeground: false });
      } else if (session) {
        session.playbackState = "none";
        session.metadata = null;
        for (const action of [
          "play",
          "pause",
          "seekbackward",
          "seekforward",
          "previoustrack",
          "nexttrack"
        ]) {
          try {
            session.setActionHandler(action, null);
          } catch {
          }
        }
      }
      if (isTauriAppPlatform() && getOSPlatform2() === "ios") {
        await invokeUseBackgroundAudio({ enabled: false }).catch(() => {
        });
      }
    }
  };

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/tts/FishAudioTTSClient.ts
  init_define_process_env();

  // doublure:@/utils/lang
  init_define_process_env();
  var isSameLang = (a, b) => (a || "").slice(0, 2) === (b || "").slice(0, 2);

  // doublure:@/utils/ssml
  init_define_process_env();
  var parseSSMLMarks = (t) => ({ marks: JSON.parse(t) });

  // doublure:./TTSUtils
  init_define_process_env();
  var TTSUtils = { getPreferredVoice: () => null, getLangVolume: () => 1, setLangVolume() {
  } };

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/tts/wordHighlight.ts
  init_define_process_env();
  var findWordIndexAtSeconds = (words, seconds) => {
    let low = 0;
    let high = words.length - 1;
    let result = -1;
    while (low <= high) {
      const mid = low + high >> 1;
      if (words[mid].start <= seconds) {
        result = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return result;
  };

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/tts/fishTimestamps.ts
  init_define_process_env();
  var decodeBase64 = (b64) => {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  };
  var parseFishTimestampStream = (body) => {
    const chunks = [];
    let size = 0;
    const snapshots = /* @__PURE__ */ new Map();
    for (const block of body.replace(/\r\n?/g, "\n").split("\n\n")) {
      const data = block.split("\n").filter((line) => line.startsWith("data:")).map((line) => line.slice(5).replace(/^ /, "")).join("\n");
      if (!data) continue;
      let event;
      try {
        event = JSON.parse(data);
      } catch {
        continue;
      }
      if (typeof event.audio_base64 === "string" && event.audio_base64) {
        const bytes = decodeBase64(event.audio_base64);
        chunks.push(bytes);
        size += bytes.length;
      }
      const segments = event.alignment?.segments;
      if (Array.isArray(segments)) {
        const seq = typeof event.chunk_seq === "number" ? event.chunk_seq : 0;
        const offset = typeof event.chunk_audio_offset_sec === "number" ? event.chunk_audio_offset_sec : 0;
        snapshots.set(seq, { offset, segments });
      }
    }
    const audio = new Uint8Array(size);
    let pos = 0;
    for (const chunk of chunks) {
      audio.set(chunk, pos);
      pos += chunk.length;
    }
    const words = [];
    for (const seq of [...snapshots.keys()].sort((a, b) => a - b)) {
      const { offset, segments } = snapshots.get(seq);
      for (const segment of segments) {
        const { text, start, end } = segment;
        if (typeof text !== "string" || !text.trim() || typeof start !== "number") continue;
        words.push({
          text,
          start: offset + start,
          end: offset + (typeof end === "number" ? end : start)
        });
      }
    }
    return { audio, words };
  };
  var round3 = (n) => Math.round(n * 1e3) / 1e3;
  var encodeWordTimings = (words) => encodeURIComponent(JSON.stringify(words.map((w) => [w.text, round3(w.start), round3(w.end)])));
  var decodeWordTimings = (value) => {
    if (!value) return null;
    try {
      const raw = JSON.parse(decodeURIComponent(value));
      if (!Array.isArray(raw)) return null;
      const words = [];
      for (const item of raw) {
        if (!Array.isArray(item)) continue;
        const [text, start, end] = item;
        if (typeof text === "string" && typeof start === "number" && typeof end === "number") {
          words.push({ text, start, end });
        }
      }
      return words;
    } catch {
      return null;
    }
  };

  // doublure:@/services/features
  init_define_process_env();
  var FISH_THROUGH_OUR_SITE = true;

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/tts/fishVoices.ts
  init_define_process_env();
  var FISH_AUDIO_VOICES = [
    {
      id: "da05ae30d8c0428eb47498df524e448c",
      name: "Claire (voix premium)",
      lang: "fr-FR"
    },
    // More French reading voices (asked 23 Nov 2026), among the most used of the
    // public Fish Audio library, generic voices only (no famous person, no
    // character): soft and calm woman (Fish "Clémence", 142,536 uses), deep
    // documentary man ("Voix de documentaire"), gentle storyteller ("Clyde").
    { id: "a288bdc744da4ad194921adad6863175", name: "Clémence (voix premium)", lang: "fr-FR" },
    { id: "b6efa2e7896645c28589046c576ddb2e", name: "Mathieu (voix premium)", lang: "fr-FR" },
    { id: "e93fc926cdcb4b0e983509743e07c726", name: "Louis (voix premium)", lang: "fr-FR" },
    { id: "933563129e564b19a115bedd57b7406a", name: "Sarah (voix premium)", lang: "en-US" },
    { id: "b347db033a6549378b48d00acb0d06cd", name: "Selene (voix premium)", lang: "en-US" },
    { id: "e3cd384158934cc9a01029cd7d278634", name: "Laura (voix premium)", lang: "en-US" },
    { id: "f6a19fe5ab494e1fa51bb1476d583a44", name: "Abby (voix premium)", lang: "en-US" },
    {
      id: "8906b5268cae414fb9b8d3da6e84413d",
      name: "Measured Storyteller (voix premium)",
      lang: "en-US"
    }
  ];
  var FISH_AUDIO_VOICE_IDS = new Set(
    FISH_AUDIO_VOICES.map((v) => v.id)
  );

  // doublure:@/utils/access
  init_define_process_env();
  var getAccessToken = async () => "essai";

  // ../../../../../Dev/readest-mois/apps/readest-app/src/services/tts/FishAudioTTSClient.ts
  var FISH_AUDIO_TTS_URL = "https://api.fish.audio/v1/tts";
  var FISH_AUDIO_TIMED_PATH = "/v1/tts/stream/with-timestamp";
  var FISH_AUDIO_TIMED_URL = `https://api.fish.audio${FISH_AUDIO_TIMED_PATH}`;
  var FISH_AUDIO_MODEL = "s2.1-pro-free";
  var FISH_AUDIO_CACHE_MAX = 128;
  var FISH_AUDIO_DEFAULT_VOICE_ID = FISH_AUDIO_VOICES[0].id;
  var getApiKey = () => define_process_env_default["NEXT_PUBLIC_FISHAUDIO_API_KEY"] || "";
  var getFishRelayUrl = () => (define_process_env_default["NEXT_PUBLIC_FISH_RELAY_URL"] || "").replace(/\/+$/, "");
  var getFishRelayToken = () => define_process_env_default["NEXT_PUBLIC_FISH_RELAY_TOKEN"] || "";
  var getClaireServerUrl = () => (define_process_env_default["NEXT_PUBLIC_CLAIRE_SERVER_URL"] || "").replace(/\/+$/, "");
  var getClaireR2Url = () => (define_process_env_default["NEXT_PUBLIC_CLAIRE_R2_URL"] || "").replace(/\/+$/, "");
  var getClaireToken = () => define_process_env_default["NEXT_PUBLIC_CLAIRE_TOKEN"] || "";
  var _discoveredServerUrl = "";
  var _discoveredServerAt = 0;
  var SERVER_URL_TTL_MS = 60 * 1e3;
  var _discoveryInFlight = null;
  var resolveClaireServerUrl = async (tauriFetch, _signal) => {
    const baked = getClaireServerUrl();
    if (baked) return baked;
    const r2 = getClaireR2Url();
    if (!r2) return "";
    const now = Date.now();
    if (_discoveredServerUrl && now - _discoveredServerAt < SERVER_URL_TTL_MS) {
      return _discoveredServerUrl;
    }
    if (_discoveryInFlight) return _discoveryInFlight;
    _discoveryInFlight = (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4e3);
      try {
        const url = `${r2}/server-url.txt`;
        const opts = { method: "GET", signal: ctrl.signal };
        const resp = tauriFetch ? await tauriFetch(url, opts) : await fetch(url, opts);
        if (resp.ok) {
          const discovered = (await resp.text()).trim().replace(/\/+$/, "");
          if (/^https?:\/\//.test(discovered)) {
            _discoveredServerUrl = discovered;
            _discoveredServerAt = Date.now();
            return discovered;
          }
        }
      } catch {
      } finally {
        clearTimeout(timer);
      }
      return _discoveredServerUrl;
    })().finally(() => {
      _discoveryInFlight = null;
    });
    return _discoveryInFlight;
  };
  var PERSIST_CACHE_NAME = "claire-tts-audio-v3";
  var LEGACY_PERSIST_CACHE_NAMES = ["claire-tts-audio-v1", "claire-tts-audio-v2"];
  var WORDS_HEADER = "X-Fish-Words";
  var hashText = (s) => {
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = (h << 5) + h + s.charCodeAt(i) >>> 0;
    return `${h.toString(16)}-${s.length.toString(16)}`;
  };
  var persistRequest = (voiceId, text) => new Request(`https://claire-tts.local/${encodeURIComponent(voiceId)}/${hashText(text)}`);
  var _persistCachePromise = null;
  var openPersistCache = () => {
    if (typeof caches === "undefined") return null;
    if (!_persistCachePromise) {
      for (const name of LEGACY_PERSIST_CACHE_NAMES) void caches.delete(name).catch(() => {
      });
      _persistCachePromise = caches.open(PERSIST_CACHE_NAME);
    }
    return _persistCachePromise;
  };
  var isValidAudio = (buffer) => {
    if (buffer.byteLength < 1024) return false;
    const b = new Uint8Array(buffer, 0, 4);
    const isRiff = b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70;
    const isId3 = b[0] === 73 && b[1] === 68 && b[2] === 51;
    const isMpegFrame = b[0] === 255 && (b[1] & 224) === 224;
    return isRiff || isId3 || isMpegFrame;
  };
  var persistedAudioExists = async (voiceId, text) => {
    const cacheP = openPersistCache();
    if (!cacheP) return false;
    try {
      const cache = await cacheP;
      return !!await cache.match(persistRequest(voiceId, text));
    } catch {
      return false;
    }
  };
  var readPersistedAudio = async (voiceId, text) => {
    const cacheP = openPersistCache();
    if (!cacheP) return null;
    try {
      const cache = await cacheP;
      const res = await cache.match(persistRequest(voiceId, text));
      if (!res) return null;
      const buffer = await res.arrayBuffer();
      if (!isValidAudio(buffer)) {
        await cache.delete(persistRequest(voiceId, text)).catch(() => {
        });
        return null;
      }
      return {
        buffer,
        type: res.headers.get("Content-Type") || "audio/mpeg",
        words: decodeWordTimings(res.headers.get(WORDS_HEADER))
      };
    } catch {
      return null;
    }
  };
  var writePersistedAudio = async (voiceId, text, buffer, type, words) => {
    const cacheP = openPersistCache();
    if (!cacheP) return;
    try {
      const cache = await cacheP;
      const headers = { "Content-Type": type };
      if (words?.length) headers[WORDS_HEADER] = encodeWordTimings(words);
      await cache.put(persistRequest(voiceId, text), new Response(buffer, { headers }));
    } catch {
    }
  };
  var deletePersistedAudio = async (voiceId, text) => {
    const cacheP = openPersistCache();
    if (!cacheP) return;
    try {
      const cache = await cacheP;
      await cache.delete(persistRequest(voiceId, text));
    } catch {
    }
  };
  var FishAudioTTSClient = class {
    name = "fish-audio";
    initialized = false;
    controller;
    appService;
    // COPY, never the module array by reference: getAllVoices() mutates
    // voice.disabled = !this.initialized on these objects. Shared, a dying
    // controller's shutdown (initialized = false) stamped Claire as disabled on
    // the very objects the NEW book's controller was already holding — setVoice
    // then missed Fish, fell through to Edge/Native/Web, and persisted that as the
    // GLOBAL preferred client. That is why Claire was replaced by a robotic voice
    // on book switch, and why it stayed broken across restarts.
    #voices = FISH_AUDIO_VOICES.map((v) => ({ ...v }));
    #primaryLang = "en";
    #speakingLang = "";
    #currentVoiceId = FISH_AUDIO_DEFAULT_VOICE_ID;
    // Our books (TTSController.readWithSharedBookVoice): the voice their shared
    // audio is made in, for its language, for this reading only. The reader's
    // own choice, kept by TTSUtils for his other books, is left alone.
    #sessionVoiceId = "";
    #rate = 1;
    // Double-buffered playback: two elements alternate so the NEXT sentence is
    // already decoded and starts inside the previous one's 'ended' handler —
    // killing the ~100-300ms per-sentence gap of a single-element src swap.
    #audioA = null;
    #audioB = null;
    #audioElement = null;
    // the CURRENTLY-playing one
    // Did the clip really reach its end? (utils/parole.ts)
    #realEnds = /* @__PURE__ */ new WeakMap();
    #isPlaying = false;
    // User pressed pause. Distinct from #isPlaying: a pause can land while a
    // sentence is still being SYNTHESIZED, i.e. before any audio exists.
    #paused = false;
    // After several consecutive R2 misses, skip the R2 probe for LOW-priority
    // preloads (cold books pay a wasted RTT per sentence otherwise). Highs keep
    // probing, and any hit re-arms probing for everyone.
    #r2ConsecMisses = 0;
    // DIAGNOSTIC: identifies THIS client instance (one per TTSController, i.e. one
    // per TTS session) in the server log. If two ids appear interleaved, two
    // sessions are speaking at once — which would explain duplicate requests for
    // the same sentence and words being dropped as they fight over the shared
    // foliate iterator.
    #sessionId = Math.random().toString(36).slice(2, 8);
    // Small cache of synthesized audio object URLs keyed by `${voiceId}:${text}`,
    // populated by preload so playback can start without a round-trip.
    #audioCache = /* @__PURE__ */ new Map();
    // Word timings of the clips in #audioCache, same keys. Absent when the audio
    // came without timings (Claire server, a relay older than the timed route):
    // such a sentence follows the page at mark level only.
    #wordTimings = /* @__PURE__ */ new Map();
    // Detaches the word tracker of the sentence being played.
    #stopTracking = null;
    // Cleared when the relay answers 404 to the timed route (deployed before it
    // existed): audio then keeps coming from the plain route, without timings.
    #timedRoute = true;
    // In-flight requests keyed by cacheKey, so the same sentence is never
    // generated twice concurrently (e.g. playback catching up to a preload).
    #inFlight = /* @__PURE__ */ new Map();
    // Set once Fish Audio refuses the ACCOUNT (401/402/403, or 429 that survives a
    // retry). Such refusals never fix themselves mid-book, so every later request
    // fails fast instead of hammering the API, and the reader is told once.
    //
    // Without this, an account-level outage looked like a broken app: cached
    // sentences played, every other one was skipped in under a second, and the
    // reader heard fragments with no explanation. That is exactly how the Gemini
    // outage of Oct 2026 presented ("it reads a few sentences then skips a lot").
    #engineDown = false;
    // Sentences in a row where NEITHER attempt reached the server at all (no
    // network, DNS failure, stalled connection). On a phone this is the common
    // failure: without it, losing signal skipped up to 5 paragraphs one by one —
    // losing the reader's place — before stopping with no explanation.
    #consecutiveUnreachable = 0;
    #reportEngineDown(status) {
      if (this.#engineDown) return;
      this.#engineDown = true;
      this.controller?.dispatchEvent(
        new CustomEvent("tts-engine-down", { detail: { engine: "Fish Audio", status } })
      );
    }
    // "Minutes d'avance" indicator: sentences banked ahead of the playhead by
    // low-priority preloads (idle bank-ahead during a pause, playback lookahead),
    // keyed by cacheKey -> character count. Keying by the FINAL synthesized text
    // means banking (low) and playback (high) converge on the same key, so a
    // sentence added when banked is removed when played — correct even in
    // translation mode (both sides see the French text). Summed and converted to
    // an estimated listen time that the TTS bar shows so the banking is visible.
    #bankedAhead = /* @__PURE__ */ new Map();
    #bankedNotifyTimer = null;
    #noteBanked(key, chars) {
      if (this.#bankedAhead.has(key)) return;
      if (this.#bankedAhead.size >= 512) {
        const oldest = this.#bankedAhead.keys().next().value;
        if (oldest !== void 0) this.#bankedAhead.delete(oldest);
      }
      this.#bankedAhead.set(key, chars);
      this.#scheduleBankedNotify();
    }
    #noteConsumed(key) {
      if (this.#bankedAhead.delete(key)) this.#scheduleBankedNotify();
    }
    #emitBankedNow() {
      let chars = 0;
      for (const c of this.#bankedAhead.values()) chars += c;
      const minutes = chars / (14 * (this.#rate || 1)) / 60;
      this.controller?.dispatchEvent(new CustomEvent("tts-banked-ahead", { detail: { minutes } }));
    }
    #scheduleBankedNotify() {
      if (this.#bankedNotifyTimer) return;
      this.#bankedNotifyTimer = setTimeout(() => {
        this.#bankedNotifyTimer = null;
        this.#emitBankedNow();
      }, 700);
    }
    // Re-emit the current banked-ahead value immediately, so a control panel that
    // opens mid-pause shows the runway right away instead of waiting for the next
    // bank/consume tick.
    emitBankedAhead() {
      this.#emitBankedNow();
    }
    constructor(controller, appService) {
      this.controller = controller;
      this.appService = appService;
    }
    async init() {
      this.#engineDown = false;
      this.#consecutiveUnreachable = 0;
      this.initialized = !!getClaireR2Url() || !!getClaireServerUrl() || !!getFishRelayUrl() || !!getApiKey() || FISH_THROUGH_OUR_SITE;
      return this.initialized;
    }
    #cacheKey(voiceId, text) {
      return `${voiceId}:${text}`;
    }
    async #synthesize(voiceId, text, signal, priority = "high") {
      const cacheKey = this.#cacheKey(voiceId, text);
      const cached = this.#audioCache.get(cacheKey);
      if (cached) {
        this.#audioCache.delete(cacheKey);
        this.#audioCache.set(cacheKey, cached);
        return cached;
      }
      const inflight = this.#inFlight.get(cacheKey);
      if (inflight && !(priority === "high" && inflight.priority === "low")) {
        try {
          return await inflight.promise;
        } catch {
        }
      }
      const task = (async () => {
        if (priority === "low" && await persistedAudioExists(voiceId, text)) {
          return "";
        }
        const persisted = await readPersistedAudio(voiceId, text);
        if (persisted) {
          return this.#storeInMemory(cacheKey, persisted.buffer, persisted.type, persisted.words);
        }
        const { buffer, type, words } = await this.#fetchAudio(voiceId, text, signal, priority);
        if (!isValidAudio(buffer)) throw new Error("Invalid audio data received.");
        await writePersistedAudio(voiceId, text, buffer, type, words);
        if (priority === "low") return "";
        return this.#storeInMemory(cacheKey, buffer, type, words);
      })();
      const entry = { promise: task, priority };
      this.#inFlight.set(cacheKey, entry);
      try {
        return await task;
      } finally {
        if (this.#inFlight.get(cacheKey) === entry) this.#inFlight.delete(cacheKey);
      }
    }
    async #fetchAudio(voiceId, text, signal, priority = "high") {
      let response;
      const isTauri = isTauriAppPlatform() && !FISH_THROUGH_OUR_SITE;
      const tauriFetch = isTauri ? (await Promise.resolve().then(() => (init_plugin_http(), plugin_http_exports))).fetch : null;
      const doFetch = tauriFetch ?? fetch;
      const serverUrl = await resolveClaireServerUrl(tauriFetch, signal);
      let deadlineFired = false;
      const fetchWithTimeout = async (url, opts, timeoutMs) => {
        const ctrl = new AbortController();
        const timer = setTimeout(() => {
          deadlineFired = true;
          ctrl.abort();
        }, timeoutMs);
        const onAbort = () => ctrl.abort();
        if (signal.aborted) ctrl.abort();
        else signal.addEventListener("abort", onAbort);
        try {
          return await doFetch(url, { ...opts, signal: ctrl.signal });
        } finally {
          clearTimeout(timer);
          signal.removeEventListener("abort", onAbort);
        }
      };
      const r2Url = getClaireR2Url();
      if (r2Url && priority === "low" && this.#r2ConsecMisses < 3) {
        try {
          const url = `${r2Url}/audio/${hashText(text)}.mp3`;
          const r2resp = await fetchWithTimeout(url, { method: "GET" }, 2500);
          if (r2resp.ok) {
            const buffer = await r2resp.arrayBuffer();
            if (isValidAudio(buffer)) {
              this.#r2ConsecMisses = 0;
              return { buffer, type: "audio/mpeg" };
            }
          }
          this.#r2ConsecMisses++;
        } catch {
          this.#r2ConsecMisses++;
        }
      }
      if (!serverUrl && getClaireR2Url()) {
        throw new Error("Claire server URL not discovered (R2 server-url.txt)");
      }
      if (serverUrl) {
        const body = JSON.stringify({ text, reference_id: "claire" });
        const token = getClaireToken();
        const headers = { "Content-Type": "application/json" };
        if (token) headers["Authorization"] = `Bearer ${token}`;
        headers["X-Claire-Priority"] = priority;
        headers["X-Claire-Session"] = this.#sessionId;
        headers["X-Claire-Lang"] = this.#speakingLang || this.#primaryLang || "?";
        let lastErr2 = null;
        for (let attempt = 0; attempt < 2; attempt++) {
          if (signal.aborted) break;
          try {
            const target = attempt === 0 ? serverUrl : await resolveClaireServerUrl(tauriFetch, signal) || serverUrl;
            deadlineFired = false;
            response = await fetchWithTimeout(
              `${target}/v1/tts`,
              { method: "POST", headers, body },
              priority === "high" ? 25e3 : 6e4
            );
            if (!response.ok) {
              if (response.status >= 502 && response.status <= 504) {
                _discoveredServerUrl = "";
                _discoveredServerAt = 0;
              }
              const detail = await response.text().catch(() => "");
              throw new Error(`Claire server failed (${response.status}): ${detail.slice(0, 200)}`);
            }
            const buffer = await response.arrayBuffer();
            if (!isValidAudio(buffer)) throw new Error("No audio data received.");
            return { buffer, type: "audio/mpeg" };
          } catch (err) {
            lastErr2 = err;
            if (signal.aborted) break;
            if (deadlineFired) break;
            _discoveredServerUrl = "";
            _discoveredServerAt = 0;
            if (attempt === 0) await new Promise((r) => setTimeout(r, 1200));
          }
        }
        throw lastErr2 instanceof Error ? lastErr2 : new Error(String(lastErr2));
      }
      if (this.#engineDown) throw new Error("Fish Audio unavailable for this account");
      const payload = JSON.stringify({
        text,
        reference_id: voiceId,
        format: "mp3",
        mp3_bitrate: 128
      });
      let lastErr = null;
      let reached = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        if (signal.aborted) break;
        try {
          const relay = getFishRelayUrl();
          const timed = this.#timedRoute;
          if (tauriFetch) {
            const url = relay ? `${relay}${timed ? FISH_AUDIO_TIMED_PATH : "/v1/tts"}` : timed ? FISH_AUDIO_TIMED_URL : FISH_AUDIO_TTS_URL;
            response = await fetchWithTimeout(
              url,
              {
                method: "POST",
                headers: relay ? { "Content-Type": "application/json", "X-Relay-Token": getFishRelayToken() } : {
                  Authorization: `Bearer ${getApiKey()}`,
                  "Content-Type": "application/json",
                  model: FISH_AUDIO_MODEL
                },
                body: payload
              },
              priority === "high" ? 2e4 : 45e3
            );
          } else {
            const accessToken = await getAccessToken();
            response = await fetch(
              `${getAPIBaseUrl()}/fishaudio/tts${timed ? "?timestamps=1" : ""}`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  ...accessToken ? { Authorization: `Bearer ${accessToken}` } : {}
                },
                body: payload,
                signal
              }
            );
          }
          reached = true;
          this.#consecutiveUnreachable = 0;
          if (!response.ok) {
            const status = response.status;
            if (timed && status === 404) {
              this.#timedRoute = false;
              attempt--;
              continue;
            }
            const detail = await response.text().catch(() => "");
            if (status === 401 || status === 402 || status === 403 || status === 503 && FISH_THROUGH_OUR_SITE || status === 429 && attempt > 0) {
              this.#reportEngineDown(status);
            }
            throw new Error(`Fish Audio TTS failed (${status}): ${detail.slice(0, 200)}`);
          }
          if ((response.headers.get("Content-Type") || "").includes("text/event-stream")) {
            const { audio, words } = parseFishTimestampStream(await response.text());
            if (!audio.byteLength) throw new Error("No audio data received.");
            return { buffer: audio.buffer, type: "audio/mpeg", words };
          }
          const buffer = await response.arrayBuffer();
          if (!buffer.byteLength) throw new Error("No audio data received.");
          return { buffer, type: "audio/mpeg" };
        } catch (err) {
          lastErr = err;
          if (signal.aborted || this.#engineDown) break;
          if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
        }
      }
      if (!reached && !signal.aborted) {
        this.#consecutiveUnreachable++;
        if (this.#consecutiveUnreachable >= 2) this.#reportEngineDown(0);
      }
      throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
    }
    #storeInMemory(cacheKey, buffer, type, words) {
      const url = URL.createObjectURL(new Blob([buffer], { type }));
      const prev = this.#audioCache.get(cacheKey);
      if (prev && prev !== url) URL.revokeObjectURL(prev);
      this.#audioCache.delete(cacheKey);
      this.#audioCache.set(cacheKey, url);
      if (words?.length) this.#wordTimings.set(cacheKey, words);
      else this.#wordTimings.delete(cacheKey);
      const liveA = this.#audioA?.src;
      const liveB = this.#audioB?.src;
      while (this.#audioCache.size > FISH_AUDIO_CACHE_MAX) {
        const oldestKey = this.#audioCache.keys().next().value;
        if (oldestKey === void 0) break;
        const oldUrl = this.#audioCache.get(oldestKey);
        this.#audioCache.delete(oldestKey);
        this.#wordTimings.delete(oldestKey);
        if (oldUrl && oldUrl !== url && oldUrl !== liveA && oldUrl !== liveB) {
          URL.revokeObjectURL(oldUrl);
        }
      }
      return url;
    }
    getVoiceIdFromLang = (lang) => {
      const sessionVoice = this.#voices.find((v) => v.id === this.#sessionVoiceId);
      if (sessionVoice && lang && isSameLang(sessionVoice.lang, lang)) return sessionVoice.id;
      const preferredVoiceId = TTSUtils.getPreferredVoice(this.name, lang);
      const preferredVoice = this.#voices.find((v) => v.id === preferredVoiceId);
      if (preferredVoice) return preferredVoice.id;
      const native = lang ? this.#voices.find((v) => isSameLang(v.lang, lang)) : void 0;
      if (native) return native.id;
      return this.#currentVoiceId || FISH_AUDIO_DEFAULT_VOICE_ID;
    };
    async *speak(ssml, signal, preload = false) {
      const { marks } = parseSSMLMarks(ssml, this.#primaryLang);
      if (preload) {
        const maxImmediate = 4;
        for (let i = 0; i < Math.min(maxImmediate, marks.length); i++) {
          if (signal.aborted) break;
          const mark = marks[i];
          const voiceId = this.getVoiceIdFromLang(mark.language);
          try {
            await this.#synthesize(voiceId, mark.text, signal, "low");
            this.#noteBanked(this.#cacheKey(voiceId, mark.text), mark.text.length);
          } catch (err) {
            console.warn("Fish Audio preload failed for mark", i, err);
          }
        }
        yield { code: "end", message: "Preload finished" };
        return;
      }
      await this.stopInternal();
      if (!this.#audioA || !this.#audioB) {
        this.#audioA = new Audio();
        this.#audioB = new Audio();
        for (const a of [this.#audioA, this.#audioB]) {
          a.setAttribute("x-webkit-airplay", "deny");
          a.preload = "auto";
          a.preservesPitch = true;
          surDemande(a);
          this.#realEnds.set(a, suivreLaFin(a));
        }
      }
      let cur = this.#audioA;
      let nxt = this.#audioB;
      const LOOKAHEAD = Math.max(3, 1 + Math.ceil(2 * this.#rate));
      const prefetchMark = (i) => {
        if (i < 0 || i >= marks.length) return;
        const m = marks[i];
        void this.#synthesize(this.getVoiceIdFromLang(m.language), m.text, signal, "high").catch(
          () => {
          }
        );
      };
      for (let i = 0; i < LOOKAHEAD; i++) prefetchMark(i);
      let consecutiveMarkErrors = 0;
      for (let markIdx = 0; markIdx < marks.length; markIdx++) {
        const mark = marks[markIdx];
        prefetchMark(markIdx + LOOKAHEAD);
        let abortHandler = null;
        try {
          const voiceId = this.getVoiceIdFromLang(mark.language);
          this.#currentVoiceId = voiceId;
          this.#speakingLang = mark.language;
          let audioUrl = await this.#synthesize(voiceId, mark.text, signal, "high");
          if (signal.aborted) {
            yield { code: "error", message: "Aborted" };
            break;
          }
          this.controller?.dispatchSpeakMark(mark);
          this.#noteConsumed(this.#cacheKey(voiceId, mark.text));
          yield {
            code: "boundary",
            message: `Start chunk: ${mark.name}`,
            mark: mark.name
          };
          const audio = cur;
          const standby = nxt;
          this.#audioElement = audio;
          this.#startWordTracking(
            audio,
            this.#wordTimings.get(this.#cacheKey(voiceId, mark.text)) ?? []
          );
          let finishCurrent = null;
          let primedUrl = null;
          abortHandler = () => {
            audio.pause();
            standby.pause();
            audio.removeAttribute("src");
            standby.removeAttribute("src");
            finishCurrent?.({ code: "error", message: "Aborted" });
          };
          if (signal.aborted) {
            yield { code: "error", message: "Aborted" };
            break;
          }
          signal.addEventListener("abort", abortHandler);
          const nextIdx = markIdx + 1;
          if (nextIdx < marks.length) {
            const nm = marks[nextIdx];
            void this.#synthesize(this.getVoiceIdFromLang(nm.language), nm.text, signal, "high").then((u) => {
              if (!u || signal.aborted) return;
              primedUrl = u;
              if (standby.src !== u) {
                standby.src = u;
                standby.load();
              }
              standby.playbackRate = this.#rate;
            }).catch(() => {
            });
          }
          const playOnce = (url) => new Promise((resolve) => {
            let resolved = false;
            const finish = (ev) => {
              if (resolved) return;
              resolved = true;
              audio.onended = null;
              audio.onerror = null;
              finishCurrent = null;
              resolve(ev);
            };
            finishCurrent = finish;
            let resumed = false;
            audio.onended = () => {
              const reached = resumed ? null : this.#realEnds.get(audio)?.();
              if (reached != null && !signal.aborted) {
                resumed = true;
                audio.currentTime = Math.max(0, reached - 1);
                audio.play().catch(() => {
                  if (this.#isPlaying) finish({ code: "end", message: `Chunk cut: ${mark.name}` });
                });
                return;
              }
              if (!signal.aborted && primedUrl && standby.src === primedUrl) {
                standby.volume = this.#volumeFor(marks[nextIdx]?.language ?? mark.language);
                standby.playbackRate = this.#rate;
                donnerLaParole(standby, audio);
                void standby.play().catch(() => {
                });
              }
              finish({ code: "end", message: `Chunk finished: ${mark.name}` });
            };
            audio.onerror = (e) => {
              console.warn("Fish Audio playback error:", e);
              finish({ code: "error", message: "Audio playback error" });
            };
            audio.volume = this.#volumeFor(mark.language);
            donnerLaParole(audio, standby);
            if (audio.src !== url) {
              audio.src = url;
            }
            if (!this.appService?.isLinuxApp) {
              audio.playbackRate = this.#rate;
            }
            if (this.#paused) return;
            this.#isPlaying = true;
            audio.play().then(() => {
              if (this.appService?.isLinuxApp) {
                audio.playbackRate = this.#rate;
              }
            }).catch((err) => {
              if (!this.#isPlaying) return;
              console.error("Failed to play Fish Audio audio:", err);
              finish({ code: "error", message: "Playback failed: " + err.message });
            });
            if (audio.ended) {
              finish({ code: "end", message: `Chunk finished: ${mark.name}` });
            }
          });
          let result = await playOnce(audioUrl);
          if (result.code === "error" && result.message === "Audio playback error" && !signal.aborted) {
            const cacheKey = this.#cacheKey(voiceId, mark.text);
            const bad = this.#audioCache.get(cacheKey);
            if (bad) {
              this.#audioCache.delete(cacheKey);
              this.#wordTimings.delete(cacheKey);
              URL.revokeObjectURL(bad);
            }
            await deletePersistedAudio(voiceId, mark.text);
            try {
              audioUrl = await this.#synthesize(voiceId, mark.text, signal, "high");
              if (!signal.aborted) {
                this.#startWordTracking(audio, this.#wordTimings.get(cacheKey) ?? []);
                result = await playOnce(audioUrl);
              }
            } catch {
            }
          }
          this.#stopWordTracking();
          yield result;
          if (result.code === "end") consecutiveMarkErrors = 0;
          if (result.code === "error" && ++consecutiveMarkErrors >= 2) break;
          if (signal.aborted) break;
          [cur, nxt] = [nxt, cur];
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.warn("Fish Audio TTS error for mark:", mark.text, message);
          yield { code: "error", message };
          if (signal.aborted || ++consecutiveMarkErrors >= 2) break;
        } finally {
          if (abortHandler) {
            signal.removeEventListener("abort", abortHandler);
          }
        }
      }
      await this.stopInternal();
    }
    // Report the word being spoken, from audio.currentTime against the clip's
    // word timings (media time, so playbackRate and pause/resume need no special
    // handling). Driven by two sources on purpose:
    //  - requestAnimationFrame, smooth enough for word-by-word highlighting, but
    //    throttled or halted when the screen is off — that alone froze the old
    //    synthetic karaoke during background playback;
    //  - the element's 'timeupdate' (~4 Hz), which keeps firing while audio
    //    plays, so a page turn is never stuck behind a halted frame loop.
    // A pause stops both by itself; 'playing' restarts the frame loop on resume.
    #startWordTracking(audio, words) {
      this.#stopWordTracking();
      const controller = this.controller;
      if (!controller) return;
      const tracking = controller.prepareSpeakWords(words.map((w) => w.text));
      if (!tracking || !words.length) return;
      let lastIndex = -1;
      let rafId = null;
      const update = () => {
        if (audio !== this.#audioElement || !audio.src) return;
        const index = findWordIndexAtSeconds(words, audio.currentTime);
        if (index >= 0 && index !== lastIndex) {
          lastIndex = index;
          controller.dispatchSpeakWord(index);
        }
      };
      const frame = () => {
        rafId = null;
        update();
        if (!audio.paused && !audio.ended) rafId = requestAnimationFrame(frame);
      };
      const onPlaying = () => {
        if (rafId === null) rafId = requestAnimationFrame(frame);
      };
      audio.addEventListener("timeupdate", update);
      audio.addEventListener("playing", onPlaying);
      if (!audio.paused) onPlaying();
      this.#stopTracking = () => {
        audio.removeEventListener("timeupdate", update);
        audio.removeEventListener("playing", onPlaying);
        if (rafId !== null) cancelAnimationFrame(rafId);
        rafId = null;
      };
    }
    #stopWordTracking() {
      this.#stopTracking?.();
      this.#stopTracking = null;
    }
    async pause() {
      this.#paused = true;
      if (!this.#isPlaying || !this.#audioElement) return true;
      this.#audioElement.pause();
      this.#isPlaying = false;
      return true;
    }
    async resume() {
      this.#paused = false;
      if (this.#isPlaying || !this.#audioElement?.src) return true;
      await this.#audioElement.play().catch(() => {
      });
      this.#isPlaying = true;
      return true;
    }
    async stop() {
      await this.stopInternal();
    }
    async stopInternal() {
      this.#stopWordTracking();
      this.#isPlaying = false;
      this.#paused = false;
      for (const a of [this.#audioA, this.#audioB]) {
        if (!a) continue;
        a.onended = null;
        a.onerror = null;
        a.pause();
        try {
          a.currentTime = 0;
        } catch {
        }
        a.removeAttribute("src");
        a.volume = 1;
      }
    }
    async setRate(rate) {
      this.setRateLive(rate);
    }
    // playbackRate keeps the pitch, so the sentence being read can change speed
    // at once: the speed control no longer restarts it at each step.
    setRateLive(rate) {
      this.#rate = rate;
      for (const a of [this.#audioA, this.#audioB]) {
        if (a) a.playbackRate = rate;
      }
    }
    // The voices are not equally loud (Claire covered the English voices,
    // reported 15 Oct 2026): the relay evens them out, and the reader sets each
    // language's volume on top.
    #volumeFor(lang) {
      return TTSUtils.getLangVolume(lang || this.#primaryLang);
    }
    setLangVolume(lang, volume) {
      TTSUtils.setLangVolume(lang, volume);
      if (this.#audioElement && isSameLang(this.#speakingLang || this.#primaryLang, lang)) {
        this.#audioElement.volume = this.#volumeFor(lang);
      }
    }
    async setPitch(_pitch) {
    }
    async setVoice(voice) {
      const selectedVoice = this.#voices.find((v) => v.id === voice);
      if (selectedVoice) {
        this.#currentVoiceId = selectedVoice.id;
      }
    }
    /** Our books: `voiceId` reads its language for this reading only ('' ends it). */
    setSessionVoice(voiceId) {
      this.#sessionVoiceId = this.#voices.some((v) => v.id === voiceId) ? voiceId : "";
    }
    async getAllVoices() {
      this.#voices.forEach((voice) => {
        voice.disabled = !this.initialized;
      });
      return this.#voices;
    }
    async getVoices(lang) {
      const locale = lang === "en" ? getUserLocale(lang) || lang : lang;
      const voices = await this.getAllVoices();
      const sameLang = voices.filter((v) => isSameLang(v.lang, lang)).sort(TTSUtils.sortVoicesPreferLocaleFunc(locale));
      const others = voices.filter((v) => !isSameLang(v.lang, lang));
      const ordered = [...sameLang, ...others];
      const voicesGroup = {
        id: "fish-audio",
        name: "Fish Audio",
        voices: ordered,
        disabled: !this.initialized || ordered.length === 0
      };
      return [voicesGroup];
    }
    setPrimaryLang(lang) {
      this.#primaryLang = lang;
    }
    supportsWordBoundaries() {
      return true;
    }
    getGranularities() {
      return ["sentence"];
    }
    getVoiceId() {
      return this.#currentVoiceId;
    }
    getSpeakingLang() {
      return this.#speakingLang;
    }
    async shutdown() {
      this.initialized = false;
      await this.stopInternal();
      this.#audioElement = null;
      this.#audioA = null;
      this.#audioB = null;
      for (const url of this.#audioCache.values()) {
        URL.revokeObjectURL(url);
      }
      this.#audioCache.clear();
      this.#wordTimings.clear();
      this.#bankedAhead.clear();
      if (this.#bankedNotifyTimer) {
        clearTimeout(this.#bankedNotifyTimer);
        this.#bankedNotifyTimer = null;
      }
      this.controller?.dispatchEvent(new CustomEvent("tts-banked-ahead", { detail: { minutes: 0 } }));
    }
  };

  // doublure:@/services/tts
  init_define_process_env();

  // s0.mp3
  var s0_default = __toBinary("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");

  // s1.mp3
  var s1_default = __toBinary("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");

  // s2.mp3
  var s2_default = __toBinary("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");

  // page-retour.ts
  var nom = window.MODE;
  var dire2 = (t) => window.webkit.messageHandlers.pont.postMessage(t);
  window.addEventListener("error", (e) => dire2(`ERREUR ${e.message}`));
  window.addEventListener("unhandledrejection", (e) => dire2(`REFUS ${e.reason}`));
  var sons = [s0_default, s1_default, s2_default];
  var durees = [12, 9, 15];
  var tous = [];
  var Vrai = window.Audio;
  window.Audio = function() {
    const a = new Vrai();
    tous.push(a);
    const qui = tous.length - 1;
    for (const e of ["play", "playing", "pause", "ended", "waiting", "stalled", "suspend", "seeking", "seeked", "error", "durationchange", "canplaythrough", "emptied"]) {
      a.addEventListener(e, () => {
        const b = a.buffered;
        dire2(`e${qui} ${e} @${a.currentTime.toFixed(2)}/${a.duration.toFixed(2)} pret ${a.readyState} recu ${b.length ? b.end(b.length - 1).toFixed(1) : "-"}`);
      });
    }
    return a;
  };
  var muetTemoin = null;
  var creer = document.createElement.bind(document);
  document.createElement = (n, o) => {
    const e = creer(n, o);
    if (n === "audio") muetTemoin = e;
    if (n === "audio" && nom.includes("sansmuet")) e.play = () => Promise.resolve();
    return e;
  };
  var phase = "attente";
  var montrer = () => {
    document.getElementById("etat").textContent = phase;
  };
  setInterval(() => {
    const p = tous.map((a) => `${a.paused ? "arret" : "lit"}${a.muted ? "/muet" : ""}@${a.currentTime.toFixed(1)}`);
    const m = muetTemoin ? ` | muet ${muetTemoin.paused ? "arret" : "lit"}${muetTemoin.muted ? "/muet" : ""}@${muetTemoin.currentTime.toFixed(1)}` : "";
    dire2(`${phase} | ${p.join(" ")}${m}`);
  }, 250);
  if (nom.includes("data")) {
    const VraiBlob = window.Blob;
    const octetsDe = /* @__PURE__ */ new WeakMap();
    window.Blob = function(parts, o) {
      const b = new VraiBlob(parts, o);
      octetsDe.set(b, parts);
      return b;
    };
    const vrai = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (b) => {
      const p = octetsDe.get(b);
      if (!p || b.type !== "audio/mpeg") return vrai(b);
      let t = "";
      for (const x of new Uint8Array(p[0])) t += String.fromCharCode(x);
      return `data:audio/mpeg;base64,${btoa(t)}`;
    };
  }
  var image = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==";
  var seance = () => {
    const phrase = (texte) => ({ bloc: 0, titre: false, texte });
    const unites = Array.from({ length: 40 }, (_, i) => ({
      dit: `Phrase ${i}. La suite.`,
      phrases: [phrase(`Phrase ${i}.`), phrase("La suite.")]
    }));
    let avant = "";
    let gardee = 0;
    const l = new LecteurSeance(
      unites,
      async (i) => ({ octets: sons[i % 3].slice().buffer, mots: [], duree: durees[i % 3] }),
      (i) => {
        phase = `${i.phase} ${i.ecoule.toFixed(1)}`;
        montrer();
        const change = avant !== i.phase;
        avant = i.phase;
        if (change && (i.phase === "pause" || i.phase === "lecture") || i.phase === "lecture" && Date.now() - gardee > 5e3) {
          gardee = Date.now();
          verrou.dire(i.phase === "lecture", i.ecoule, i.total, 1);
        }
      }
    );
    const commande = (n, faire) => () => {
      dire2(`commande ${n}`);
      faire();
    };
    const verrou = new EcranVerrouille(
      { title: `TEMOIN ${nom}`, artist: "Temoin", album: "Essai", artwork: image },
      {
        jouer: commande("play", () => l.jouer()),
        pause: commande("pause", () => l.pause()),
        reculer: commande("reculer", () => l.decaler(-15)),
        avancer: commande("avancer", () => l.decaler(15))
      }
    );
    const parNom = { play: commande("play", () => l.jouer()), pause: commande("pause", () => l.pause()) };
    window.commander = (c) => parNom[c]();
    void verrou.ouvrir().then(() => {
      l.jouer();
      void l.aller(0, 0);
    });
    document.getElementById("stop").addEventListener("click", () => {
      dire2("appui arreter");
      l.pause();
    });
  };
  var sonMuet = () => {
    const site = nom.includes("site");
    const muet = site ? document.createElement("audio") : ouvrirSilence();
    if (site) {
      muet.setAttribute("x-webkit-airplay", "deny");
      muet.preload = "auto";
      muet.loop = true;
      muet.src = SILENCE_DATA;
    }
    muet.addEventListener("play", () => {
      navigator.mediaSession.metadata = null;
    }, { once: true });
    void muet.play();
    return (lit) => {
      if (site) return;
      if (!lit) muet.pause();
      else if (muet.paused) void muet.play().catch(() => {
      });
    };
  };
  var telephone = () => {
    const ms = navigator.mediaSession;
    let n = 0;
    let lit = false;
    dire2('garde {"enabled":true}');
    const suivre = sonMuet();
    const dis = () => dire2(`voix dis Phrase numero ${n}. Voici la suite de la phrase, assez longue pour durer quelques secondes.`);
    window.finPhrase = () => {
      n++;
      if (lit) dis();
    };
    const etat = (e) => {
      if (lit === e) return;
      lit = e;
      phase = `${e ? "lecture" : "pause"} ${n}`;
      ms.playbackState = e ? "playing" : "paused";
      dire2(`garde {"enabled":true,"reading":${e}}`);
      suivre(e);
      if (e) dis();
      else dire2("voix tais");
      ms.metadata = new MediaMetadata({ title: `TEMOIN ${nom}`, artist: "Temoin", album: "Essai", artwork: [{ src: image }] });
      montrer();
    };
    const bascule = (c) => () => {
      dire2(`commande ${c}`);
      etat(!lit);
    };
    ms.setActionHandler("play", bascule("play"));
    ms.setActionHandler("pause", bascule("pause"));
    etat(true);
  };
  var liseuse = async () => {
    let n = 0;
    window.fetch = async () => {
      await new Promise((oui) => setTimeout(oui, 300));
      return new Response(sons[n++ % 3].slice().buffer, { headers: { "Content-Type": "audio/mpeg" } });
    };
    const ms = navigator.mediaSession;
    dire2('garde {"enabled":true}');
    const suivre = sonMuet();
    const client = new FishAudioTTSClient(void 0, { isLinuxApp: false });
    dire2(`voix prete ${await client.init()}`);
    let lit = true;
    const etat = (e) => {
      lit = e;
      phase = e ? "lecture" : "pause";
      ms.playbackState = e ? "playing" : "paused";
      dire2(`garde {"enabled":true,"reading":${e}}`);
      suivre(e);
      montrer();
    };
    const bascule = () => {
      if (lit) void client.pause();
      else void client.resume();
      etat(!lit);
    };
    const actions = [
      ["play", () => {
        dire2("commande play");
        bascule();
      }],
      ["pause", () => {
        dire2("commande pause");
        bascule();
      }],
      ["seekforward", () => dire2("commande avancer")],
      ["seekbackward", () => dire2("commande reculer")],
      ["nexttrack", () => dire2("commande suivant")],
      ["previoustrack", () => dire2("commande precedent")]
    ];
    for (const [a, f] of actions) ms.setActionHandler(a, f);
    window.commander = (c) => actions.find(([a]) => a === c)[1]();
    etat(true);
    const signal = new AbortController().signal;
    for (let p = 0; p < 30; p++) {
      const marks = Array.from({ length: 6 }, (_, i) => ({ name: `${i}`, text: `Paragraphe ${p}, phrase ${i}.`, language: "fr" }));
      for await (const e of client.speak(JSON.stringify(marks), signal)) {
        if (e.code === "error") dire2(`voix : ${e.message}`);
        if (e.code === "boundary") {
          ms.metadata = new MediaMetadata({ title: `TEMOIN ${nom}`, artist: "Temoin", album: "Essai", artwork: [{ src: image }] });
        }
      }
    }
  };
  var nu = () => {
    const p = [new Audio(), new Audio()];
    let n = 0;
    let avant = 0;
    const poser = (a, i) => {
      a.preload = "auto";
      a.src = URL.createObjectURL(new Blob([sons[i % 3].slice().buffer], { type: "audio/mpeg" }));
      a.load();
    };
    const suite2 = () => {
      const a = p[n % 2];
      void a.play();
      poser(p[(n + 1) % 2], n + 1);
    };
    for (const a of p) {
      a.addEventListener("ended", () => {
        avant += durees[n % 3];
        n++;
        suite2();
      });
      a.addEventListener("timeupdate", () => {
        if (a === p[n % 2]) phase = `lecture ${(avant + a.currentTime).toFixed(1)}`;
      });
    }
    poser(p[0], 0);
    suite2();
  };
  var course = () => {
    const attendre = (ms) => new Promise((oui) => setTimeout(oui, ms));
    const telephone2 = HTMLMediaElement.prototype.play;
    const compte = {};
    const retards = [-1, 0, 4, 10, 25, 60];
    const suivre = async (qui, a, decalage) => {
      a.preload = "auto";
      a.src = URL.createObjectURL(new Blob([sons[2].slice().buffer], { type: "audio/mpeg" }));
      a.load();
      compte[qui] = retards.flatMap(() => [0, 0]);
      await attendre(1500 + decalage);
      for (let i = 0; i < 25 * retards.length; i++) {
        const r = i % retards.length;
        const parti = new Promise((oui) => a.addEventListener("play", oui, { once: true }));
        if (qui === "garde") {
          a.muted = true;
          void telephone2.call(a).catch(() => {
          });
          await parti;
        } else {
          void a.play().catch(() => {
          });
          if (retards[r] >= 0) {
            await parti;
            if (retards[r]) await attendre(retards[r]);
          }
          a.pause();
          a.currentTime = 0;
        }
        await attendre(250 + Math.random() * 250);
        a.muted = false;
        void a.play().catch((e) => dire2(`${qui} refus ${e.name}`));
        await attendre(1300);
        const s = a.currentTime;
        const c = compte[qui];
        c[2 * r + 1]++;
        if (s < 0.3) {
          c[2 * r]++;
          dire2(`${qui} BLOQUE a ${s.toFixed(2)} s, arrete apres ${retards[r]} ms`);
          a.pause();
          void a.play().catch(() => {
          });
          await attendre(900);
          dire2(`${qui} apres pause et lecture : ${a.currentTime.toFixed(2)} s`);
        }
        a.pause();
        a.currentTime = 0;
        await attendre(120 + Math.random() * 120);
      }
      dire2(`COURSE ${qui} : ` + retards.map((x, k) => `${x < 0 ? "meme instant" : `${x} ms`} ${compte[qui][2 * k]}/${compte[qui][2 * k + 1]}`).join(", "));
    };
    phase = "course";
    dire2('garde {"enabled":true}');
    const garde = surDemande;
    void Promise.all(["nu0", "nu1", "corrige", "garde"].map((qui, i) => {
      const a = new Vrai();
      if (i > 1) garde?.(a);
      return suivre(qui, a, 130 * i);
    })).then(() => dire2("COURSE FINIE"));
  };
  document.getElementById("go").addEventListener("click", () => {
    dire2("appui");
    setTimeout(() => dire2(`session ${navigator.audioSession?.type ?? "absente"}`), 4e3);
    if (nom.startsWith("course")) course();
    else if (nom.startsWith("liseuse")) void liseuse();
    else if (nom.startsWith("telephone")) telephone();
    else if (nom.startsWith("nu")) nu();
    else seance();
  });
  dire2("page prete");
})();
