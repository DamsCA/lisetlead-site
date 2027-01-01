import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FORMATION_FIN, type NomPage, pageAppli, repondre } from '@/libs/ouiread/pageAppli';
import { APP_STORE, GOOGLE_PLAY, lireTelephone } from '@/libs/ouiread/sceneAppli';
import { SONDE_PAGE } from '@/utils/sondePage';

// lisetlead.com/liens and /appli (owner's ask, 30 Dec 2026: the three free books are
// received in the app, from the App Store or Google Play; the site stays aside).

const IPHONE_TIKTOK =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_37.0.0 BytedanceWebview/d8a21c6';
const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID_TIKTOK =
  'Mozilla/5.0 (Linux; Android 14; SM-A145F Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.6723.107 Mobile Safari/537.36 trill_370004 BytedanceWebview/d8a21c6';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ORDINATEUR =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';
const TOUS = [IPHONE_TIKTOK, IPHONE_SAFARI, ANDROID_TIKTOK, ANDROID_CHROME, ORDINATEUR];

const AVANT = FORMATION_FIN - 1;
const html = (page: NomPage, navigateur: string, maintenant = AVANT) =>
  pageAppli({ page, navigateur, maintenant, sonde: SONDE_PAGE });
const lire = (page: NomPage, navigateur: string, maintenant = AVANT) =>
  new DOMParser().parseFromString(html(page, navigateur, maintenant), 'text/html');
const texte = (noeud: Element | null) =>
  (noeud?.textContent ?? '')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const adresses = (doc: Document, choix: string) =>
  [...doc.querySelectorAll(choix)].map((a) => a.getAttribute('href'));

describe('where the gold button leads', () => {
  it('inside TikTok, /liens hands the reader over to /appli with a plain link', () => {
    for (const navigateur of [IPHONE_TIKTOK, ANDROID_TIKTOK]) {
      const doc = lire('liens', navigateur);
      expect(adresses(doc, '.bouton')).toEqual(['/appli']);
      expect(adresses(doc, '.scene')).toEqual(['/appli']);
      expect(doc.querySelector('.bouton')?.getAttribute('data-lel')).toBe('liens_appli');
      // The stores do not open from TikTok's browser: no address of theirs there.
      expect(doc.body.innerHTML).not.toMatch(/apps\.apple\.com|play\.google\.com/);
      expect(doc.querySelector('[data-boutique]')).toBe(null);
    }
  });

  it('everywhere else, it is the store of the reader’s own phone', () => {
    for (const page of ['liens', 'appli'] as const) {
      expect(adresses(lire(page, IPHONE_SAFARI), '.bouton')).toEqual([APP_STORE]);
      expect(adresses(lire(page, IPHONE_SAFARI), '.scene')).toEqual([APP_STORE]);
      expect(adresses(lire(page, ANDROID_CHROME), '.bouton')).toEqual([GOOGLE_PLAY]);
      expect(adresses(lire(page, ANDROID_CHROME), '.scene')).toEqual([GOOGLE_PLAY]);
      expect(adresses(lire(page, ORDINATEUR), '.bouton')).toEqual([APP_STORE, GOOGLE_PLAY]);
    }
    expect(adresses(lire('appli', IPHONE_TIKTOK), '.bouton')).toEqual([APP_STORE]);
    expect(adresses(lire('appli', ANDROID_TIKTOK), '.bouton')).toEqual([GOOGLE_PLAY]);
  });

  it('says which store, in the button, the seal and the sentence', () => {
    const iphone = lire('liens', IPHONE_TIKTOK);
    expect(texte(iphone.querySelector('.bouton'))).toBe(
      'Recevoir mes 3 livres offertsDans l’appli, sur l’App Store',
    );
    expect(texte(iphone.querySelector('.sceau'))).toBe('App Store');
    expect(texte(iphone.querySelector('.sous'))).toBe(
      'Installez Lis et Lead depuis l’App Store : ils arrivent dès votre inscription.',
    );
    const android = lire('liens', ANDROID_TIKTOK);
    expect(texte(android.querySelector('.bouton'))).toBe(
      'Recevoir mes 3 livres offertsDans l’appli, sur Google Play',
    );
    expect(texte(android.querySelector('.sous'))).toContain('depuis Google Play');
    expect(texte(lire('appli', IPHONE_SAFARI).querySelector('.bouton'))).toBe(
      'Ouvrir l’App StorePuis touchez « Obtenir »',
    );
    expect(texte(lire('appli', ANDROID_CHROME).querySelector('.bouton'))).toBe(
      'Ouvrir Google PlayPuis touchez « Installer »',
    );
  });

  it('reads the phone', () => {
    expect(TOUS.map(lireTelephone)).toEqual(['iphone', 'iphone', 'android', 'android', 'autre']);
    expect(lireTelephone('')).toBe('autre');
  });
});

describe('what the page says', () => {
  it('the three books are received in the app; the site is one small link at the bottom', () => {
    for (const navigateur of TOUS) {
      for (const page of ['liens', 'appli'] as const) {
        const doc = lire(page, navigateur);
        expect(texte(doc.querySelector('h1'))).toMatch(/3 livres .*dans l’appli$/);
        expect(texte(doc.body)).not.toMatch(/application web|sans rien installer|[Bb]ientôt/);
        const site = doc.querySelectorAll('main a[href="/?site=1"]');
        expect(site).toHaveLength(1);
        expect(site[0]!.closest('.pied')).not.toBe(null);
        expect(site[0]!.getAttribute('data-lel')).toBe('liens_web');
      }
    }
    expect(lire('liens', IPHONE_TIKTOK).querySelectorAll('.livres li')).toHaveLength(3);
  });

  it('never sends the reader to the browser’s menu, and has no price', () => {
    for (const page of ['liens', 'appli'] as const) {
      const dit = texte(lire(page, IPHONE_TIKTOK).body.querySelector('main'));
      expect(dit).not.toMatch(/navigateur|⋯|Safari|Chrome/);
      expect(dit).not.toMatch(/€|\$/);
    }
  });

  it('Kevin’s free training goes away by itself, his monthly live call stays', () => {
    const kevin = (maintenant: number) =>
      [...lire('liens', IPHONE_TIKTOK, maintenant).querySelectorAll('.kevin a')].map((a) =>
        a.getAttribute('data-lel'),
      );
    expect(kevin(FORMATION_FIN - 1)).toEqual(['liens_formation_kevin', 'liens_mentorat_kevin']);
    expect(kevin(FORMATION_FIN)).toEqual(['liens_mentorat_kevin']);
    expect(lire('appli', IPHONE_SAFARI).querySelector('.kevin')).toBe(null);
  });

  it('French spacing: no « : » alone at the start of a line, no store name cut in two', () => {
    for (const navigateur of TOUS) {
      const corps = lire('liens', navigateur).querySelector('main')!.textContent!;
      expect(corps).not.toMatch(/ [:;!?»]|« |App Store|Google Play/);
    }
  });
});

// Owner's words, 1 Jan 2027: « le lien qui est en bio, il faut qu'il soit cohérent avec la
// campagne. Kevin reste les boutons au-dessus. Mais en dessous, on doit voir la cohérence
// avec la campagne. Pour les applications. »
describe('the campaign of the reading challenge', () => {
  const LE = (jour: string) => Date.parse(`2027-01-${jour}T12:00:00Z`);
  const defi = (navigateur: string, maintenant: number) =>
    new DOMParser().parseFromString(
      pageAppli({ page: 'appli', navigateur, maintenant, sonde: SONDE_PAGE, defi: true }),
      'text/html',
    );

  it('/liens: Kevin first as ever, then the month to win, and the apps to sign up in', () => {
    const doc = lire('liens', ANDROID_TIKTOK, LE('01'));
    const avant = lire('liens', ANDROID_TIKTOK, FORMATION_FIN);
    expect(doc.querySelector('.kevin')!.outerHTML).toBe(avant.querySelector('.kevin')!.outerHTML);
    const ordre = [...doc.querySelectorAll('.kevin, h1')].map((e) => e.tagName);
    expect(ordre.at(-1)).toBe('H1');
    expect(texte(doc.querySelector('h1'))).toBe('Gagne 1 mois de Lis et Lead Plus offert');
    expect(texte(doc.body)).toContain(
      'Défi lecture : 15 minutes par jour, 10 jours. Inscris-toi maintenant, départ le 8 janvier.',
    );
    expect(texte(doc.querySelector('.bouton'))).toBe('Je m’inscrisDans l’appli, sur Google Play');
    expect(adresses(doc, '.bouton')).toEqual(['/appli?defi']);
    expect(adresses(doc, 'a[href="/defi/reglement"]')).toHaveLength(1);
    const ordinateur = lire('liens', ORDINATEUR, LE('01'));
    expect(adresses(ordinateur, '.bouton')).toEqual([APP_STORE, GOOGLE_PLAY]);
    expect(texte(ordinateur.body)).toContain('Je m’inscris sur iPhone');
  });

  it('says « tu » all along, with no price', () => {
    for (const navigateur of TOUS) {
      for (const doc of [lire('liens', navigateur, LE('01')), defi(navigateur, LE('01'))]) {
        const dit = texte(doc.querySelector('main'));
        expect(dit).not.toMatch(/\b(vous|votre|vos)\b|[€$]/i);
        expect(doc.querySelector('main')!.textContent).not.toMatch(
          / [:;!?»]|« |App Store|Google Play/,
        );
      }
    }
  });

  it('/appli goes on with it when one comes from there, and stays as it is otherwise', () => {
    expect(texte(defi(ANDROID_CHROME, LE('01')).querySelector('h1'))).toBe(
      'Ton mois de Plus se gagne dans l’appli',
    );
    expect(texte(defi(ANDROID_CHROME, LE('01')).body)).toContain('à partir du 8 janvier');
    expect(texte(defi(ANDROID_CHROME, LE('10')).body)).toContain('d’ici le 31 janvier');
    expect(html('appli', ANDROID_CHROME, LE('01'))).toBe(
      html('appli', ANDROID_CHROME, FORMATION_FIN),
    );
  });

  it('ends by itself when ten days are no longer possible', () => {
    expect(texte(lire('liens', IPHONE_SAFARI, LE('22')).body)).toContain('C’est parti');
    for (const navigateur of TOUS) {
      expect(html('liens', navigateur, LE('23'))).toBe(html('liens', navigateur, FORMATION_FIN));
      expect(defi(navigateur, LE('23')).documentElement.outerHTML).toBe(
        lire('appli', navigateur, FORMATION_FIN).documentElement.outerHTML,
      );
    }
  });
});

describe('a page that stands on its own', () => {
  it('needs no other site, and every file it names is there', () => {
    for (const navigateur of TOUS) {
      const page = html('liens', navigateur) + html('appli', navigateur);
      const fichiers = [
        ...page.matchAll(/(?:src="|url\()(\/[^")]+)/g),
        ...page.matchAll(/<link rel="(?:icon|apple-touch-icon|preload)"[^>]*href="([^"]+)"/g),
      ].map((m) => m[1]!);
      expect(fichiers.length).toBeGreaterThan(8);
      for (const f of new Set(fichiers)) {
        expect(existsSync(join(process.cwd(), 'public', f)), f).toBe(true);
      }
      expect(page).not.toMatch(/<(?:script|img|iframe)[^>]*src="https?:/);
      expect(page).not.toMatch(/url\(["']?https?:/);
    }
  });

  it('moves in step on a slow phone: only opacity and transform change', () => {
    const style = lire('liens', IPHONE_SAFARI).querySelector('style')!.textContent!;
    const mouvements = [...style.matchAll(/@keyframes (\w+)\{((?:[^{}]*\{[^{}]*\})*)\}/g)]
      // The name typed in the help sheet is not part of the scene.
      .filter(([, nom]) => nom !== 'tape');
    expect(mouvements.length).toBeGreaterThan(12);
    for (const [, nom, etapes] of mouvements) {
      for (const [, propriete] of etapes!.matchAll(/[{;]([\w-]+):/g)) {
        expect(
          ['opacity', 'transform', 'animation-timing-function'],
          `${nom} changes ${propriete}`,
        ).toContain(propriete);
      }
    }
  });

  it('every tap it counts is accepted by the counter', () => {
    const route = readFileSync(join(process.cwd(), 'src/app/api/stats/evenement/route.ts'), 'utf8');
    const noms = new Set(
      TOUS.flatMap((navigateur) =>
        (['liens', 'appli'] as const).flatMap((page) =>
          [...lire(page, navigateur).querySelectorAll('[data-lel]')].map(
            (a) => a.getAttribute('data-lel')!,
          ),
        ),
      ),
    );
    expect(noms.size).toBeGreaterThan(5);
    for (const nom of [
      ...noms,
      'liens_app_store_parti',
      'liens_app_store_bloque',
      'liens_play_parti',
      'liens_play_bloque',
      'liens_nom_copie',
      'appli_qr',
    ]) {
      expect(route, nom).toContain(`'${nom}'`);
    }
  });

  it('answers with the page of the phone that asks, never kept', async () => {
    const reponse = repondre(
      'liens',
      new Request('https://lisetlead.com/liens', { headers: { 'user-agent': ANDROID_TIKTOK } }),
      SONDE_PAGE,
    );
    expect(reponse.status).toBe(200);
    expect(reponse.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(reponse.headers.get('Cache-Control')).toMatch(/no-cache/);
    expect(reponse.headers.get('Vary')).toBe('User-Agent');
    const page = await reponse.text();
    expect(page).toMatch(/^<!DOCTYPE html>/);
    expect(page).toContain('noindex');
    expect(page).toContain('sur Google\u00a0Play');
  });
});

// The page in a document and a window of its own, with its two scripts, so that each test
// starts afresh.
const ouvrir = (page: NomPage, userAgent: string, moi: string | null = null, search = '') => {
  const doc = window.document.implementation.createHTMLDocument('appli');
  doc.body.innerHTML = lire(page, userAgent).body.innerHTML;
  const scripts = [...html(page, userAgent).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) => m[1]!,
  );
  let visibilite: DocumentVisibilityState = 'visible';
  Object.defineProperty(doc, 'visibilityState', { get: () => visibilite, configurable: true });
  let devant = true;
  doc.hasFocus = () => devant;
  const fenetre = Object.assign(new EventTarget(), {
    location: { pathname: `/${page}`, search, href: `https://lisetlead.com/${page}` },
  });
  const sendBeacon = vi.fn((_adresse: string, _corps: string) => true);
  const writeText = vi.fn((_texte: string) => Promise.resolve());
  const stockage = { getItem: (cle: string) => (cle === 'lel-moi' ? moi : null) };
  expect(scripts).toHaveLength(2);
  for (const script of scripts) {
    new Function('window', 'document', 'navigator', 'localStorage', script)(
      fenetre,
      doc,
      { userAgent, sendBeacon, clipboard: { writeText } },
      stockage,
    );
  }
  return {
    envoyes: () => sendBeacon.mock.calls.map((appel) => JSON.parse(appel[1]).e),
    // A tap on the drawing inside the button.
    toucher: (choix = '.bouton svg') => {
      const clic = new MouseEvent('click', { bubbles: true, cancelable: true });
      doc.querySelector(choix)!.dispatchEvent(clic);
      return clic;
    },
    // The store came to the front, then the reader comes back.
    cacher: () => {
      visibilite = 'hidden';
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    revenir: () => {
      visibilite = 'visible';
      doc.dispatchEvent(new Event('visibilitychange'));
    },
    couvrir: () => {
      devant = false;
    },
    aide: () => !doc.querySelector<HTMLElement>('#fiche')!.hidden,
    dire: (choix: string) => texte(doc.querySelector(choix)),
    adresse: () => fenetre.location.href,
    cadre: () => doc.querySelector('iframe')?.getAttribute('src') ?? null,
    writeText,
  };
};

// The address behind « Voir dans l'appli Play Store », on Google Play's own page.
const APPLI_PLAY =
  'intent://play.google.com/store/apps/details?id=com.lisetlead.app#Intent;scheme=https;action=android.intent.action.VIEW;package=com.android.vending;end';

describe('what happens after the tap', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('counts the page once drawn, and the tap', () => {
    const page = ouvrir('liens', IPHONE_TIKTOK);
    expect(page.envoyes()).toEqual(['vue']);
    // The link itself does the work: TikTok opens /appli in the phone's browser.
    expect(page.toucher().defaultPrevented).toBe(false);
    vi.advanceTimersByTime(9000);
    expect(page.aide()).toBe(false);
    expect(page.envoyes()).toEqual(['vue', 'liens_appli']);
  });

  it('knows a phone that scanned the code of the home page', () => {
    const page = ouvrir('appli', IPHONE_SAFARI, null, '?qr');
    expect(page.envoyes()).toEqual(['vue', 'appli_qr']);
  });

  it('in the phone’s browser, opens the store and says nothing more', () => {
    for (const [navigateur, nom] of [
      [IPHONE_SAFARI, 'liens_app_store'],
      [ANDROID_CHROME, 'liens_play'],
    ] as const) {
      const page = ouvrir('appli', navigateur);
      expect(page.toucher().defaultPrevented).toBe(false);
      page.cacher();
      vi.advanceTimersByTime(9000);
      page.revenir();
      expect(page.aide()).toBe(false);
      expect(page.envoyes()).toEqual(['vue', nom, `${nom}_parti`]);
      // Back on the page, the button works again.
      page.toucher();
      page.cacher();
      vi.advanceTimersByTime(9000);
      expect(page.envoyes().slice(3)).toEqual([nom, `${nom}_parti`]);
    }
  });

  it('when the store does not open, shows how to find the app there', () => {
    const page = ouvrir('appli', IPHONE_SAFARI);
    page.toucher();
    vi.advanceTimersByTime(3999);
    expect(page.aide()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(page.aide()).toBe(true);
    expect(page.dire('#fiche-titre')).toBe('Ouvrez l’App Store et cherchez « Lis et Lead »');
    expect(page.envoyes()).toEqual(['vue', 'liens_app_store', 'liens_app_store_bloque']);
    page.toucher('.croix');
    expect(page.aide()).toBe(false);
    // Shown again after a new tap, but said once.
    page.toucher();
    vi.advanceTimersByTime(4000);
    expect(page.aide()).toBe(true);
    expect(page.envoyes()).toEqual([
      'vue',
      'liens_app_store',
      'liens_app_store_bloque',
      'liens_app_store',
    ]);
  });

  it('in TikTok on an iPhone, says it sooner', () => {
    const page = ouvrir('appli', IPHONE_TIKTOK);
    page.toucher();
    vi.advanceTimersByTime(1200);
    expect(page.aide()).toBe(true);
  });

  it('in TikTok on Android, asks the phone for the Google Play app', () => {
    const page = ouvrir('appli', ANDROID_TIKTOK);
    expect(page.toucher().defaultPrevented).toBe(true);
    expect(page.adresse()).toBe(APPLI_PLAY);
    page.cacher();
    vi.advanceTimersByTime(9000);
    expect(page.cadre()).toBe(null);
    expect(page.aide()).toBe(false);
    expect(page.envoyes()).toEqual(['vue', 'liens_play', 'liens_play_parti']);
  });

  it('when TikTok ignores it, tries once more out of sight, then shows the help', () => {
    const page = ouvrir('appli', ANDROID_TIKTOK);
    page.toucher();
    vi.advanceTimersByTime(899);
    expect(page.cadre()).toBe(null);
    vi.advanceTimersByTime(1);
    expect(page.cadre()).toBe('market://details?id=com.lisetlead.app');
    // A second tap meanwhile changes nothing.
    expect(page.toucher().defaultPrevented).toBe(true);
    vi.advanceTimersByTime(1100);
    expect(page.cadre()).toBe(null);
    expect(page.aide()).toBe(true);
    expect(page.dire('#fiche-titre')).toBe('Ouvrez Google Play et cherchez « Lis et Lead »');
    expect(page.envoyes()).toEqual(['vue', 'liens_play', 'liens_play', 'liens_play_bloque']);
  });

  it('with a window of TikTok over the page, does not ask twice', () => {
    const page = ouvrir('appli', ANDROID_TIKTOK);
    page.toucher();
    page.couvrir();
    vi.advanceTimersByTime(1000);
    expect(page.cadre()).toBe(null);
  });

  it('copies the name to look for', async () => {
    const page = ouvrir('appli', ANDROID_TIKTOK);
    page.toucher();
    vi.advanceTimersByTime(2000);
    page.toucher('#copier');
    await vi.advanceTimersByTimeAsync(0);
    expect(page.writeText).toHaveBeenCalledWith('Lis et Lead');
    expect(page.dire('#copier')).toBe('Nom copié : collez-le dans Google Play');
    expect(page.envoyes()).toContain('liens_nom_copie');
  });

  it('works on a phone that is not counted, and sends nothing', () => {
    const page = ouvrir('appli', IPHONE_TIKTOK, '1');
    page.toucher();
    vi.advanceTimersByTime(1200);
    expect(page.aide()).toBe(true);
    expect(page.envoyes()).toEqual([]);
  });

  it('on a computer, both stores are plain links and there is no help to show', () => {
    const doc = lire('liens', ORDINATEUR);
    expect(doc.querySelector('#fiche')).toBe(null);
    const page = ouvrir('liens', ORDINATEUR);
    expect(page.toucher().defaultPrevented).toBe(false);
    vi.advanceTimersByTime(9000);
    expect(page.envoyes()).toEqual(['vue', 'liens_app_store']);
  });
});
