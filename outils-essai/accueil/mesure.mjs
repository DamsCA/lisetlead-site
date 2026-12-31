// L'accueil de lisetlead.com, vu par un visiteur qui arrive : au bout de combien de temps il voit quelque chose, puis la fenêtre des livres offerts.
//   BASE=https://lisetlead.com node mesure.mjs      (rien n'est compté dans l'audience)
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
const B = process.env.BASE || 'https://lisetlead.com'; const S = 'sortie/mesure'; mkdirSync(S, { recursive: true });
const V = ' lel-verif';
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' + V,
  android: 'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36' + V,
};
const RESEAUX = { lent: { latence: 150, bas: 1.6, haut: 0.75, puce: 4 }, moyen: { latence: 60, bas: 9, haut: 3, puce: 2 } };
const lignes = [];
for (const [tel, reseau, chemin] of [['android', 'lent', '/'], ['iphone', 'moyen', '/'], ['android', 'lent', '/appli']]) {
  const r = RESEAUX[reseau]; const nav = await chromium.launch({ args: ['--mute-audio'] });
  const c = await nav.newContext({ viewport: { width: 390, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA[tel], locale: 'fr-FR', serviceWorkers: 'block' });
  await c.addInitScript(() => {
    try { localStorage.setItem('lel-moi', '1'); } catch {}
    const t = (window.__t = {});
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') t.premier = Math.round(e.startTime); }).observe({ type: 'paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { t.principal = Math.round(e.startTime); t.quoi = (e.element && (e.element.className || e.element.tagName) || '').toString().slice(0, 60); } }).observe({ type: 'largest-contentful-paint', buffered: true });
    const voir = () => { if (!t.fenetre && (document.querySelector('.lel-invite__carte') || document.querySelector('lel-accueil'))) t.fenetre = Math.round(performance.now()); if (!t.biblio && document.querySelector('[aria-label="Votre bibliothèque"], .library-page, .bookshelf')) t.biblio = Math.round(performance.now()); const a = document.querySelector('lel-accueil'); if (!t.pret && a && t.biblio && !/attend/.test(a.className)) t.pret = Math.round(performance.now()); };
    new MutationObserver(voir).observe(document, { childList: true, subtree: true, attributes: true });
  });
  await c.route('**/api/stats/**', (q) => q.abort());
  const p = await c.newPage(); const cdp = await c.newCDPSession(p); await cdp.send('Network.enable');
  let octets = 0; cdp.on('Network.loadingFinished', (e) => { octets += e.encodedDataLength; });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: r.latence, downloadThroughput: (r.bas * 1e6) / 8, uploadThroughput: (r.haut * 1e6) / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: r.puce });
  const nom = `${tel}-${reseau}${chemin.replace(/\//g, '-')}`; const debut = Date.now();
  await p.goto(B + chemin, { waitUntil: 'commit' });
  let octetsFenetre = 0;
  for (let i = 0; i < 60; i++) {
    await p.screenshot({ path: `${S}/${nom}-${String(i).padStart(2, '0')}.png`, timeout: 20000 }).catch(() => {});
    const t = await p.evaluate(() => window.__t).catch(() => ({}));
    if (t.fenetre && !octetsFenetre) octetsFenetre = octets;
    // L'accueil : jusqu'à ce que la bibliothèque soit là elle aussi, derrière la fenêtre (45 s au plus).
    if (t.fenetre && Date.now() - debut > t.fenetre + 3500 && (t.pret || chemin !== '/')) break;
    if (Date.now() - debut > 45000) break;
    if (chemin !== '/' && i > 5) break;
    await p.waitForTimeout(700);
  }
  const t = await p.evaluate(() => window.__t);
  const l = `${nom} : premier dessin ${t.premier ?? '-'} ms, plus grand ${t.principal ?? '-'} ms (${t.quoi ?? ''}), bibliothèque ${t.biblio ?? '-'} ms, fenêtre ${t.fenetre ?? '-'} ms, tout le site ${t.pret ?? '-'} ms, ${Math.round((octetsFenetre || octets) / 1024)} Ko`;
  console.log(l); lignes.push(l); await nav.close();
}
writeFileSync(`${S}/mesure.txt`, lignes.join('\n'));
