// Ce que partagent les outils : un téléphone d'essai, hors de l'audience, avec deux voix muettes, et l'import d'un livre.
import * as pw from 'playwright';
export const base = process.env.BASE || 'https://lisetlead.com';

const avant = () => {
  try {
    localStorage.setItem('lel-moi', '1');
    localStorage.setItem('lel-tutoriel-vu:visiteur', '1');
    localStorage.setItem('lel-bienvenue-vue', '1');
    sessionStorage.setItem('lel-invitation-fermee', '1');
  } catch {}
  // La pastille du serveur d'essai de Next se pose sur la barre du bas : on la cache.
  addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style');
    s.textContent = 'nextjs-portal{display:none!important}';
    document.head.appendChild(s);
  });
  // Les machines d'essai n'ont aucune voix : deux voix de téléphone, muettes, qui mettent le temps de lire.
  if (!window.speechSynthesis?.getVoices().length) {
    const voix = [['Amélie', 'fr-CA'], ['Thomas', 'fr-FR'], ['Samantha', 'en-US'], ['Daniel', 'en-GB']].map(([name, lang], i) => ({
      name, lang, voiceURI: `com.apple.voice.compact.${lang}.${name}`, localService: true, default: i === 1,
    }));
    let minuteur;
    const synthese = {
      onvoiceschanged: null, speaking: false, paused: false, pending: false,
      getVoices: () => voix,
      speak(u) {
        synthese.speaking = true;
        u.onstart?.({ type: 'start' });
        minuteur = setTimeout(() => {
          synthese.speaking = false;
          u.onend?.({ type: 'end' });
        }, 400 + (u.text || '').length * 60 / (u.rate || 1));
      },
      cancel() { clearTimeout(minuteur); synthese.speaking = false; },
      pause() {}, resume() {}, addEventListener() {}, removeEventListener() {},
    };
    try {
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => synthese });
    } catch {}
    // Le moteur de Safari garde le sien : on lui prête alors ces voix.
    if (window.speechSynthesis !== synthese)
      for (const k of ['getVoices', 'speak', 'cancel', 'pause', 'resume'])
        Object.defineProperty(Object.getPrototypeOf(window.speechSynthesis), k, { configurable: true, value: synthese[k] });
    window.SpeechSynthesisUtterance = class { constructor(t = '') { this.text = t; this.rate = 1; this.pitch = 1; this.lang = ''; this.voice = null; } };
  }
  const k = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file') {
      this.id = 'fichier-ici';
      this.style.position = 'fixed';
      document.body.appendChild(this);
      return;
    }
    return k.call(this);
  };
};

export const telephone = async (browser, moteur, width, height, sombre = false) => {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    isMobile: width < 900,
    hasTouch: true,
    locale: 'fr-FR',
    colorScheme: sombre ? 'dark' : 'light',
    timezoneId: 'Europe/Paris',
    userAgent: width < 900 ? pw.devices[moteur === 'webkit' ? 'iPhone 15' : 'Pixel 7'].userAgent : undefined,
  });
  await ctx.addCookies([{ name: 'lel_moi', value: '1', url: base }]);
  await ctx.route('**/api/stats/**', (r) => r.abort());
  await ctx.addInitScript(avant);
  return ctx;
};

/** Importe un fichier depuis la bibliothèque et ouvre le livre ; rend son adresse. */
export const importer = async (page, fichier, dire) => {
  await page.goto(`${base}/library`, { waitUntil: 'load', timeout: 45000 });
  await page.getByText('Plus tard, je visite').first().click({ timeout: 6000 }).catch(() => dire('pas de cadeau'));
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 2500 }).catch(() => {});
  await page.waitForTimeout(500);
  const bouton = page.getByRole('button', { name: 'Importer des livres' }).last();
  await bouton.click({ timeout: 8000 });
  await page.waitForTimeout(400);
  // Bibliothèque déjà garnie : le bouton ouvre un menu.
  if (!(await page.locator('#fichier-ici').count())) await page.getByText('Depuis un fichier local').first().click({ timeout: 4000 }).catch(() => dire('menu d’import inconnu'));
  await page.locator('#fichier-ici').setInputFiles(fichier);
  await page.waitForTimeout(3500);
};
