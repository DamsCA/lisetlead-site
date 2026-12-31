// La story du defi dans les moteurs de Safari (iOS 26 et 15.4) et de Chrome : chaque ecran photographie, chaque debordement releve, et les gestes (toucher, passer, fermer).
import { mkdirSync } from 'node:fs';
import * as pw from 'playwright';
const { BASE, NOM } = process.env;
mkdirSync('sortie', { recursive: true });
const TAILLES = [['iphone', 390, 724], ['petit', 320, 508], ['couche', 664, 320]];
for (const moteur of (process.env.MOTEURS || 'webkit').split(' ')) {
  const b = await pw[moteur].launch();
  console.log(`#### ${NOM} ${moteur} ${b.version()}`);
  for (const [nom, w, h] of TAILLES) {
    const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'fr-FR' });
    const p = await c.newPage(), erreurs = [];
    p.on('pageerror', (e) => erreurs.push(String(e).slice(0, 200)));
    await p.goto(`${BASE}/apercu.html`, { waitUntil: 'load' });
    await p.waitForTimeout(1200);
    const recit = [];
    for (let i = 1; i <= 8; i++) {
      await p.waitForTimeout(900);
      const m = await p.evaluate(() => {
        const s = document.querySelector('.lb'), r = s?.getBoundingClientRect(), corps = s?.querySelector('.lb__corps') ?? s;
        const dehors = [...(s?.querySelectorAll('h2,h3,p,li,button,b,strong,span,img') ?? [])].filter((e) => { const a = e.getBoundingClientRect(); return a.width && a.height && !e.closest('.sr-only') && !e.classList.contains('sr-only') && (a.left < r.left - 1 || a.right > r.right + 1 || a.bottom > r.bottom + 1); });
        return { titre: (s?.querySelector('h2')?.textContent ?? '').slice(0, 40), dehors: dehors.map((e) => `${e.tagName}:${e.textContent.slice(0, 20)}`).slice(0, 4), defile: corps ? corps.scrollHeight - corps.clientHeight : null };
      });
      recit.push(`${i}. ${m.titre}${m.dehors.length ? ' DEHORS ' + m.dehors.join(',') : ''}${m.defile > 1 ? ` defile ${m.defile}` : ''}`);
      await p.screenshot({ path: `sortie/${NOM}-${moteur}-${nom}-${i}.png` });
      if (i < 8) await p.touchscreen.tap(w * 0.75, h * 0.45);
    }
    console.log(nom.padEnd(8), recit.join(' | '), erreurs.length ? 'ERREURS ' + erreurs.join(' | ') : 'aucune erreur');
    // Revenir en arriere, puis laisser avancer toute seule.
    await p.getByRole('button', { name: /^Alexandrine/ }).tap(); await p.waitForTimeout(500);
    await p.touchscreen.tap(w * 0.75, h * 0.45); await p.waitForTimeout(400); const apres = await p.evaluate(() => document.querySelector('.lb')?.innerText.replace(/\s+/g, ' ').slice(0, 60));
    await p.touchscreen.tap(w * 0.1, h * 0.45); await p.waitForTimeout(400); const retour = await p.evaluate(() => document.querySelector('.lb')?.innerText.replace(/\s+/g, ' ').slice(0, 60));
    await p.waitForTimeout(6500); const seule = await p.evaluate(() => document.querySelector('.lb')?.innerText.replace(/\s+/g, ' ').slice(0, 60));
    console.log(nom.padEnd(8), 'avance:', apres, '| recule:', retour, '| seule apres 6,5 s:', seule);
    await c.close();
  }
  await b.close();
}
