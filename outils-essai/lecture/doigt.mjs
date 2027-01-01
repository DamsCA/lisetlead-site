// Le doigt tourne la page, dans le moteur de Safari (et de Chrome) : ce qu'on voit sous le doigt est-il bien la page lue ?
// Photos : avant, doigt posé, un peu tiré, à mi-chemin, après. Comparaison sur le PC : comparer-glisse.py. QUOI = aller | retour | tout
import * as pw from 'playwright';
import { writeFileSync } from 'node:fs';
import { importer, telephone } from './commun.mjs';
const PAGES = Number(process.env.PAGES || 6), QUOI = process.env.QUOI || 'tout';
const dire = (...x) => console.log(new Date().toISOString().slice(11, 19), ...x);
// Un doigt : les mêmes évènements que le téléphone, sur la page du livre sous ce point.
const toucher = (page, type, x, y) => page.evaluate(([type, x, y]) => {
  if (type === 'touchstart') {
    const cs = document.querySelector('foliate-view').renderer.getContents();
    const c = cs.find(({ doc }) => { const f = doc.defaultView.frameElement.getBoundingClientRect(); return f.left <= x && f.right >= x; }) ?? cs[0];
    const f = c.doc.defaultView.frameElement.getBoundingClientRect();
    window.__doigt = { cible: c.doc.elementFromPoint(x - f.left, y - f.top) ?? c.doc.body, cadre: c.doc.defaultView.frameElement, W: c.doc.defaultView };
  }
  const { cible, cadre, W } = window.__doigt, f = cadre.getBoundingClientRect();
  const t = { identifier: 7, target: cible, clientX: x - f.left, clientY: y - f.top, pageX: x - f.left, pageY: y - f.top, screenX: x, screenY: y, touchType: 'direct' };
  const e = new W.Event(type, { bubbles: true, cancelable: true }), liste = type === 'touchend' ? [] : [t];
  for (const [k, v] of [['touches', liste], ['targetTouches', liste], ['changedTouches', [t]]]) Object.defineProperty(e, k, { value: v });
  cible.dispatchEvent(e);
}, [type, x, y]);
for (const moteur of (process.env.MOTEURS || 'webkit').split(' ')) {
  const nav = await pw[moteur].launch();
  for (const taille of (process.env.TAILLES || '390x844').split(' ')) {
    const [w, h] = taille.split('x').map(Number), nom = `sortie/${moteur}-${taille}`, R = [];
    const ctx = await telephone(nav, moteur, w, h, process.env.SOMBRE === '1'); const page = await ctx.newPage(); page.setDefaultTimeout(60000);
    page.on('pageerror', (e) => dire('ERREUR PAGE', String(e).slice(0, 200)));
    try {
      await importer(page, process.env.EPUB, dire); await page.touchscreen.tap(Math.round(w * 0.27), 440).catch(() => {});
      await page.waitForURL(/reader/, { waitUntil: 'commit' }); await page.waitForFunction(() => document.querySelector('foliate-view')?.renderer?.getContents?.()?.length > 0); await page.waitForTimeout(5000);
      const info = await page.evaluate(() => { const r = document.querySelector('foliate-view').renderer; return { glisse: !r.hasAttribute('no-swipe'), anime: r.hasAttribute('animated'), livre: !!document.startViewTransition && CSS.supports('view-transition-group', 'nearest'), fenetre: !!document.querySelector('[role=dialog]') }; });
      dire(moteur, taille, JSON.stringify(info));
      const photo = (k) => page.screenshot({ path: `${nom}-${k}.png` }), y = Math.round(h * 0.55);
      const geste = async (i, sens) => {
        const x0 = sens < 0 ? w - 46 : 46; await photo(`${i}-avant`); await toucher(page, 'touchstart', x0, y); await page.waitForTimeout(80); await photo(`${i}-pose`);
        for (let d = 6; d <= 42; d += 6) { await toucher(page, 'touchmove', x0 + sens * d, y); await page.waitForTimeout(12); } await page.waitForTimeout(200); await photo(`${i}-pendant`);
        for (let d = 48; d <= w * 0.5; d += 16) { await toucher(page, 'touchmove', x0 + sens * d, y); await page.waitForTimeout(12); } await page.waitForTimeout(120); await photo(`${i}-milieu`);
        for (let d = Math.round(w * 0.5); d <= w * 0.75; d += 24) { await toucher(page, 'touchmove', x0 + sens * d, y); await page.waitForTimeout(12); } await toucher(page, 'touchend', x0 + sens * w * 0.75, y); await page.waitForTimeout(900); await photo(`${i}-apres`);
        R.push({ i, sens });
      };
      await page.evaluate(() => document.querySelector('foliate-view').goTo(3)); await page.waitForTimeout(1500);
      if (QUOI !== 'retour') for (let i = 0; i < PAGES; i++) await geste(i, -1);
      if (QUOI !== 'aller') for (let i = PAGES; i < PAGES + 3; i++) await geste(i, 1);
    } catch (e) { dire('ARRET', moteur, taille, String(e).slice(0, 300)); await page.screenshot({ path: `${nom}-arret.png` }).catch(() => {}); }
    writeFileSync(`${nom}.json`, JSON.stringify({ moteur, w, h, echelle: 2, R })); dire(moteur, taille, R.length, 'gestes'); await ctx.close();
  }
  await nav.close();
}
