import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  process.env['NEXT_PUBLIC_AUTH_PROVIDERS'] = 'google,apple';
});

import {
  codeAScanner,
  type FenetreAccueil,
  type GesteAccueil,
  scriptDePage,
} from '@/libs/ouiread/fenetreAccueil';
import { APP_STORE, GOOGLE_PLAY, SUR_LE_SITE } from '@/libs/ouiread/sceneAppli';

// The window that welcomes a visitor on lisetlead.com, the phone app first (owner's go,
// 31 Dec 2026: « Oui, l'appli d'abord »).

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPHONE_TIKTOK =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.0.0 BytedanceWebview/d8a21c6';
const IPHONE_INSTAGRAM =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 360.0.0.30.109 (iPhone15,3; iOS 18_1; fr_FR)';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ANDROID_TIKTOK =
  'Mozilla/5.0 (Linux; Android 14; SM-A145F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.107 Mobile Safari/537.36 trill_370004 BytedanceWebview/d8a21c6';
const ORDINATEUR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const IPAD =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const TOUS = [IPHONE, IPHONE_TIKTOK, IPHONE_INSTAGRAM, ANDROID, ANDROID_TIKTOK, ORDINATEUR];

const stockage = (contenu: Record<string, string> = {}) => {
  const cles = new Map(Object.entries(contenu));
  return {
    getItem: (cle: string) => cles.get(cle) ?? null,
    setItem: (cle: string, valeur: string) => void cles.set(cle, valeur),
    key: (i: number) => [...cles.keys()][i] ?? null,
    get length() {
      return cles.size;
    },
  };
};

interface Visite {
  adresse?: string;
  doigts?: number;
  local?: ReturnType<typeof stockage>;
  session?: ReturnType<typeof stockage>;
}

// The page's script in a window and a document of its own: a visit that starts afresh.
const visiter = (userAgent: string, { adresse = '/', doigts = 0, ...reste }: Visite = {}) => {
  const cadre = window.document.body.appendChild(window.document.createElement('iframe'));
  const page = cadre.contentWindow!;
  const doc = cadre.contentDocument!;
  let visibilite: DocumentVisibilityState = 'visible';
  Object.defineProperty(doc, 'visibilityState', { get: () => visibilite, configurable: true });
  const url = new URL(adresse, 'https://lisetlead.com');
  const envoyer = vi.fn((_evenement: string) => {});
  const fenetre = {
    addEventListener: page.addEventListener.bind(page),
    removeEventListener: page.removeEventListener.bind(page),
    dispatchEvent: page.dispatchEvent.bind(page),
    location: { pathname: url.pathname, search: url.search },
    __lelEnvoyer: envoyer,
  } as unknown as Window;
  new Function('window', 'document', 'navigator', 'localStorage', 'sessionStorage', scriptDePage())(
    fenetre,
    doc,
    { userAgent, maxTouchPoints: doigts },
    reste.local ?? stockage(),
    reste.session ?? stockage(),
  );
  const hote = () => doc.querySelector('lel-accueil');
  const dedans = <E extends Element = HTMLElement>(choix: string) => [
    ...(hote()?.shadowRoot?.querySelectorAll<E>(choix) ?? []),
  ];
  return {
    fenetre,
    doc,
    accueil: fenetre.__lelAccueil as FenetreAccueil,
    hote,
    dedans,
    envoyes: () => envoyer.mock.calls.map(([evenement]) => evenement),
    toucher: (choix: string) => {
      const clic = new MouseEvent('click', { bubbles: true, cancelable: true, composed: true });
      dedans(choix)[0]!.dispatchEvent(clic);
      return clic;
    },
    touche: (key: string) => doc.dispatchEvent(new KeyboardEvent('keydown', { key })),
    cacher: () => {
      visibilite = 'hidden';
      doc.dispatchEvent(new Event('visibilitychange'));
    },
  };
};

const texte = (noeud: Element | undefined) =>
  (noeud?.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const adresses = (v: ReturnType<typeof visiter>, choix: string) =>
  v.dedans(choix).map((a) => a.getAttribute('href'));
const voies = (v: ReturnType<typeof visiter>) => v.dedans('.voie .court').map(texte);

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  window.document.body.replaceChildren();
});

describe('the phone app comes first', () => {
  it('leads to the store of the visitor’s own phone', () => {
    for (const [navigateur, boutique, nom, magasin] of [
      [IPHONE, APP_STORE, 'invitation_app_store', 'l’App Store'],
      [IPHONE_INSTAGRAM, APP_STORE, 'invitation_app_store', 'l’App Store'],
      [ANDROID, GOOGLE_PLAY, 'invitation_play', 'Google Play'],
    ] as const) {
      const v = visiter(navigateur);
      expect(adresses(v, '.bouton, .tableau')).toEqual([boutique, boutique]);
      expect(v.dedans('.bouton')[0]!.dataset['lel']).toBe(nom);
      expect(texte(v.dedans('.titre')[0])).toBe('3 livres offerts dans l’appli');
      expect(texte(v.dedans('.sous')[0])).toBe(
        'Installez l’appli gratuite Lis et Lead : ils arrivent dès votre inscription.',
      );
      expect(texte(v.dedans('.bouton')[0])).toBe(
        `Recevoir mes 3 livres offertsDans l’appli, sur ${magasin}`,
      );
    }
  });

  it('inside TikTok, which opens no store, leads to /appli with a plain link', () => {
    for (const navigateur of [IPHONE_TIKTOK, ANDROID_TIKTOK]) {
      const v = visiter(navigateur);
      expect(adresses(v, '.bouton, .tableau')).toEqual(['/appli', '/appli']);
      expect(v.dedans('.bouton')[0]!.dataset['lel']).toBe('invitation_page_appli');
      expect(v.dedans('[data-boutique]')).toHaveLength(0);
      expect(v.hote()!.shadowRoot!.innerHTML).not.toMatch(/apps\.apple\.com|play\.google\.com/);
      expect(v.toucher('.bouton b').defaultPrevented).toBe(false);
      expect(v.envoyes().at(-1)).toBe('invitation_page_appli');
    }
  });

  it('on a computer, shows a code to scan with the phone', () => {
    const v = visiter(ORDINATEUR);
    expect(texte(v.dedans('.scan')[0])).toContain('l’appareil photo de votre téléphone');
    expect(texte(v.dedans('.scan')[0])).toContain('lisetlead.com/appli');
    expect(v.dedans('.code path')[0]!.getAttribute('d')).toBe(codeAScanner());
    expect(adresses(v, '.bouton')).toEqual(['/appli']);
    expect(v.hote()!.className).toBe('ordinateur attend');
  });

  it('knows an iPad that says it is a Mac', () => {
    expect(adresses(visiter(IPAD, { doigts: 5 }), '.bouton')).toEqual([APP_STORE]);
    expect(visiter(IPAD).dedans('.scan')).toHaveLength(1);
  });
});

describe('the sign-up on the site stays just below', () => {
  it('offers what works where the visitor is', () => {
    expect(voies(visiter(IPHONE))).toEqual(['Apple', 'Google', 'E-mail']);
    expect(voies(visiter(ANDROID))).toEqual(['Google', 'E-mail']);
    expect(voies(visiter(ORDINATEUR))).toEqual(['Google', 'Apple', 'E-mail']);
    // Nobody is signed in to Google inside these apps.
    expect(voies(visiter(IPHONE_TIKTOK))).toEqual(['Apple', 'E-mail']);
    expect(voies(visiter(IPHONE_INSTAGRAM))).toEqual(['Apple', 'E-mail']);
    expect(voies(visiter(ANDROID_TIKTOK))).toEqual(['E-mail']);
    for (const navigateur of TOUS) {
      const v = visiter(navigateur);
      expect(adresses(v, 'a.voie')).toEqual(['/auth?inscription=1']);
      expect(texte(v.dedans('.ou')[0])).toMatch(/^ou inscrivez-vous sur (le site|cet ordinateur)/);
      // After the gold button, never before.
      const [bouton, premiere] = [v.dedans('.bouton')[0]!, v.dedans('.voie')[0]!];
      expect(bouton.compareDocumentPosition(premiere)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
  });

  it('comes first for a reader who chose the site on the links page', () => {
    const session = stockage();
    const v = visiter(IPHONE, { adresse: SUR_LE_SITE, session });
    expect(texte(v.dedans('.titre')[0])).toBe('Vos 3 livres sur le site');
    expect(v.dedans('.bouton, .tableau, .scan')).toHaveLength(0);
    expect(v.dedans('.eventail img')).toHaveLength(3);
    expect(v.dedans('.voie .long').map(texte)).toEqual([
      'Recevoir mes livres avec Apple',
      'Recevoir mes livres avec Google',
      'Créer mon compte avec mon e-mail',
    ]);
    // The app stays one line away.
    expect(adresses(v, '.plutot a')).toEqual([APP_STORE]);
    expect(adresses(visiter(ANDROID_TIKTOK, { adresse: SUR_LE_SITE }), '.plutot a')).toEqual([
      '/appli',
    ]);
    // Still so on the next page of this visit, not on the next visit.
    const apres = visiter(IPHONE, { adresse: '/library', session });
    expect(texte(apres.dedans('.titre')[0])).toBe('Vos 3 livres sur le site');
    expect(texte(visiter(IPHONE).dedans('.titre')[0])).toBe('3 livres offerts dans l’appli');
  });

  it('says each thing once, with one title', () => {
    for (const navigateur of TOUS) {
      for (const adresse of ['/', SUR_LE_SITE]) {
        const v = visiter(navigateur, { adresse });
        expect(v.dedans('#titre')).toHaveLength(1);
        expect(v.dedans('[aria-labelledby="titre"]')).toHaveLength(1);
        const dit = texte(v.dedans('.fenetre')[0]);
        expect(dit).not.toMatch(/€|\$|application web|[Bb]ientôt/);
        const corps = v.dedans('.carte')[0]!.textContent!;
        expect(corps).not.toMatch(/ [:;!?»]|« |App Store|Google Play|Lis et Lead [:s]/);
      }
    }
  });
});

describe('who sees it', () => {
  it('a visitor on the home page or in the library', () => {
    for (const adresse of ['/', '/library', '/library/', '/?utm_source=tiktok']) {
      expect(visiter(IPHONE, { adresse }).hote(), adresse).not.toBe(null);
    }
  });

  it('nobody else', () => {
    for (const adresse of ['/auth', '/reader', '/decouvrir', '/library?livre=it-works']) {
      expect(visiter(IPHONE, { adresse }).hote(), adresse).toBe(null);
    }
    for (const cle of ['token', 'user', 'sb-wwpqbnjk-auth-token']) {
      const v = visiter(IPHONE, { local: stockage({ [cle]: 'x' }) });
      expect(v.hote(), cle).toBe(null);
      expect(v.envoyes()).toEqual([]);
    }
  });

  it('not again in the visit where it was closed', () => {
    const session = stockage();
    visiter(IPHONE, { session }).toucher('.plus-tard');
    expect(visiter(IPHONE, { session }).hote()).toBe(null);
  });

  it('is counted once, with the page it stands for', () => {
    const v = visiter(ANDROID);
    expect(v.envoyes()).toEqual(['vue', 'invitation_vue']);
    expect(v.fenetre.__lelVue).toBe(true);
    expect(v.fenetre.__lelVueEnvoyee).toBe(true);
    v.accueil.ouvrir();
    expect(v.envoyes()).toHaveLength(2);
    expect(visiter(IPHONE_TIKTOK).envoyes()).toEqual(['vue', 'invitation_vue', 'invitation_appli']);
  });
});

describe('before the site’s own scripts', () => {
  it('keeps a tap on Google or Apple until the site can sign in', () => {
    const v = visiter(ANDROID);
    v.toucher('.voie svg');
    expect(v.accueil.voulu).toBe('google');
    expect(v.dedans('.occupe')).toHaveLength(1);
    expect(v.envoyes().at(-1)).toBe('invitation_google');
    // Never stuck: the button is offered again.
    vi.advanceTimersByTime(20_000);
    expect(v.dedans('.occupe')).toHaveLength(0);
  });

  it('closed, leaves the brand on screen until the library is there', () => {
    const v = visiter(IPHONE);
    v.toucher('.plus-tard');
    expect(v.envoyes().at(-1)).toBe('invitation_fermee');
    vi.advanceTimersByTime(5000);
    expect(v.hote()!.className).toBe('iphone attend fermee');
    expect(texte(v.dedans('.attente')[0])).toBe('Votre bibliothèque s’ouvre…Réessayer');
    v.accueil.arriver();
    vi.advanceTimersByTime(400);
    expect(v.hote()).toBe(null);
  });

  it('open, shows the library behind it as soon as it is there', () => {
    const v = visiter(IPHONE);
    expect(v.hote()!.className).toBe('iphone attend');
    v.accueil.arriver();
    vi.advanceTimersByTime(400);
    expect(v.hote()!.className).toBe('iphone');
    // Put back if the page was drawn again without it.
    const hote = v.hote()!;
    hote.remove();
    v.accueil.arriver();
    expect(v.hote()).toBe(hote);
  });
});

describe('once the site is there', () => {
  const pret = (navigateur: string) => {
    const v = visiter(navigateur);
    const gestes: GesteAccueil[] = [];
    v.accueil.agir = (geste) => void gestes.push(geste);
    v.accueil.arriver();
    return { ...v, gestes };
  };

  it('signs in at once', () => {
    const v = pret(IPHONE);
    v.toucher('[data-geste="apple"]');
    v.toucher('[data-geste="google"] .court');
    expect(v.gestes).toEqual(['apple', 'google']);
    expect(v.accueil.voulu).toBe(null);
    expect(v.dedans('.occupe')).toHaveLength(1);
  });

  it('closes on « Plus tard », the cross, the page behind and Escape, and says so in the tap', () => {
    for (const choix of ['.plus-tard', '.croix', '.fond', null]) {
      const v = pret(ANDROID);
      if (choix) v.toucher(choix);
      else v.touche('Escape');
      expect(v.gestes).toEqual(['fermer']);
      expect(v.accueil.fermee).toBe(true);
      vi.advanceTimersByTime(400);
      expect(v.hote()).toBe(null);
      // Opened again by the tour, it is a new window.
      v.accueil.ouvrir();
      expect(v.hote()!.className).toBe('android');
      expect(v.accueil.fermee).toBe(false);
    }
  });

  it('knows whether the store came to the front', () => {
    const v = pret(ANDROID);
    expect(v.toucher('.bouton b').defaultPrevented).toBe(false);
    v.cacher();
    expect(v.envoyes().slice(2)).toEqual(['invitation_play', 'invitation_play_parti']);

    const reste = pret(IPHONE);
    reste.toucher('.scene');
    vi.advanceTimersByTime(4000);
    reste.cacher();
    expect(reste.envoyes().slice(2)).toEqual(['invitation_app_store']);
  });
});

describe('a script that stands in the page', () => {
  it('never ends its own tag, and runs in the oldest browsers inside other apps', () => {
    const script = scriptDePage();
    expect(script).not.toMatch(/<\/|<!--/);
    const code = script.replace(/var (HTML|STYLE)=.*?;\n/g, '');
    expect(code.length).toBeLessThan(9000);
    expect(code).not.toMatch(/=>|`|\b(?:const|let|class|async|await)\b|\?\.|\?\?/);
  });

  it('names only files that are there', () => {
    const fichiers = [...scriptDePage().matchAll(/(?:src=\\"|url\()(\/[^")\\]+)/g)].map(
      (m) => m[1]!,
    );
    expect(new Set(fichiers).size).toBeGreaterThan(5);
    for (const f of fichiers) expect(existsSync(join(process.cwd(), 'public', f)), f).toBe(true);
  });

  it('moves in step on a slow phone: only opacity and transform change', () => {
    const style = visiter(IPHONE).dedans('style')[0]!.textContent!;
    const mouvements = [...style.matchAll(/@keyframes (\w+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)];
    expect(mouvements.length).toBeGreaterThan(15);
    for (const [, nom, etapes] of mouvements) {
      for (const [, propriete] of etapes!.matchAll(/[{;]([\w-]+):/g)) {
        expect(
          ['opacity', 'transform', 'animation-timing-function'],
          `${nom} changes ${propriete}`,
        ).toContain(propriete);
      }
    }
  });

  // A finger put on a button, then lifted. What the browser makes of it is left to the test.
  const poserLeDoigt = (v: ReturnType<typeof visiter>, choix: string, ms = 90, glisse = 0) => {
    const bouton = v.dedans(choix)[0]!;
    const evenement = (nom: string, clientX: number, touches: number) => {
      const point = { clientX, clientY: 300 };
      const ev = new Event(nom, { bubbles: true, composed: true });
      bouton.dispatchEvent(
        Object.assign(ev, { touches: Array(touches).fill(point), changedTouches: [point] }),
      );
    };
    evenement('touchstart', 100, 1);
    vi.advanceTimersByTime(ms);
    evenement('touchend', 100 + glisse, 0);
  };

  it('a tap whose click the iPhone dropped still works, once', () => {
    const v = visiter(IPHONE);
    poserLeDoigt(v, '.voie[data-geste="apple"] svg');
    vi.advanceTimersByTime(340);
    expect(v.envoyes()).not.toContain('invitation_apple');
    vi.advanceTimersByTime(60);
    expect(v.accueil.voulu).toBe('apple');
    poserLeDoigt(v, '.plus-tard');
    vi.advanceTimersByTime(5000);
    expect(v.accueil.ouverte).toBe(false);
    expect(v.envoyes().slice(-2)).toEqual(['invitation_apple', 'invitation_fermee']);
  });

  it('a tap that was clicked is not played again, even on a page that was busy', () => {
    const v = visiter(IPHONE);
    poserLeDoigt(v, '.or .bouton');
    v.toucher('.or .bouton');
    vi.advanceTimersByTime(5000);
    poserLeDoigt(v, '.voie[data-geste="google"]');
    vi.advanceTimersByTime(355);
    v.toucher('.voie[data-geste="google"]');
    vi.advanceTimersByTime(5000);
    expect(v.envoyes().slice(-2)).toEqual(['invitation_app_store', 'invitation_google']);
  });

  it('a finger that slides, or that stays, is not a tap', () => {
    const v = visiter(IPHONE);
    const avant = v.envoyes();
    poserLeDoigt(v, '.or .bouton', 90, 40);
    poserLeDoigt(v, '.or .bouton', 900);
    vi.advanceTimersByTime(5000);
    expect(v.envoyes()).toEqual(avant);
  });

  it('answers while the site starts, when React stops every tap at the document', () => {
    for (const poser of [false, true]) {
      const v = visiter(IPHONE);
      for (const nom of ['touchstart', 'touchend', 'click', 'keydown']) {
        v.doc.addEventListener(nom, (ev) => ev.stopPropagation(), true);
      }
      const toucher = (choix: string) => {
        if (poser) poserLeDoigt(v, choix);
        else v.toucher(choix);
        vi.advanceTimersByTime(5000);
      };
      toucher('.voie[data-geste="apple"] svg');
      expect(v.accueil.voulu).toBe('apple');
      toucher('.or .bouton');
      toucher('.plus-tard');
      expect(v.accueil.ouverte).toBe(false);
      expect(v.envoyes().slice(-3)).toEqual([
        'invitation_apple',
        'invitation_app_store',
        'invitation_fermee',
      ]);
      v.accueil.ouvrir();
      v.touche('Escape');
      expect(v.accueil.ouverte).toBe(false);
    }
  });

  it('every tap it counts is accepted by the counter', () => {
    const route = readFileSync(join(process.cwd(), 'src/app/api/stats/evenement/route.ts'), 'utf8');
    const noms = new Set(
      TOUS.flatMap((navigateur) =>
        visiter(navigateur)
          .dedans('[data-lel]')
          .map((a) => a.dataset['lel']!),
      ),
    );
    expect(noms.size).toBe(6);
    for (const nom of [...noms, 'invitation_app_store_parti', 'invitation_play_parti']) {
      expect(route, nom).toContain(`'${nom}'`);
    }
  });

  it('draws the code with its three corners, and a hole for the icon', () => {
    const modules = Array.from({ length: 33 }, () => Array<number>(33).fill(0));
    for (const [, x, y, h] of codeAScanner().matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
      for (let i = 0; i < Number(h); i++) modules[Number(y)]![Number(x) + i] = 1;
    }
    const coin = (x0: number, y0: number) =>
      Array.from({ length: 7 }, (_, y) => modules[y0 + y]!.slice(x0, x0 + 7).join('')).join(' ');
    const attendu = '1111111 1000001 1011101 1011101 1011101 1000001 1111111';
    expect([coin(0, 0), coin(26, 0), coin(0, 26)]).toEqual([attendu, attendu, attendu]);
    const milieu = modules.slice(12, 21).flatMap((l) => l.slice(12, 21));
    expect(milieu.reduce((a, b) => a + b, 0)).toBe(0);
  });
});
