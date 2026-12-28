// Pendant que la voix lit : les molettes du temps et de la vitesse, au doigt puis aux flèches ; puis une recherche tapée
// lentement, qui doit garder le clavier malgré les phrases qui passent. Chromium seulement.
import { mkdirSync, writeFileSync } from 'node:fs';
import * as pw from 'playwright';
import { importer, telephone } from './commun.mjs';
const [width, height] = [390, 844];
const out = `sortie/molette-${width}x${height}`;
mkdirSync(out, { recursive: true });
const journal = [];
const dire = (...a) => journal.push(a.join(' '));
const nav = await pw.chromium.launch({ args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await telephone(nav, 'chromium', width, height);
const page = await ctx.newPage();
page.on('pageerror', (e) => dire('ERREUR PAGE', String(e).slice(0, 160)));
try {
  await importer(page, process.env.EPUB || 'livre.epub', dire);
  if (!/reader/.test(page.url())) await page.locator('.book-item, .bookitem-main, [role=button]:has(img)').first().click({ timeout: 8000 });
  await page.waitForURL(/reader/, { timeout: 30000 });
  await page.waitForTimeout(6000);
  await page.getByRole('button', { name: 'Passer' }).click({ timeout: 2500 }).catch(() => {});
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(500);
  }
  if (!(await page.evaluate(() => !!document.querySelector('.footer-bar:not(.pointer-events-none)')))) await page.touchscreen.tap(width / 2, height / 2);
  await page.waitForTimeout(900);
  await page.locator('.footer-bar button:visible', { hasText: 'Écouter' }).first().tap();
  await page.waitForTimeout(6000);
  await page.locator('[data-testid="tts-bar"] button:visible').last().tap();
  await page.waitForTimeout(1200);
  const cdp = await ctx.newCDPSession(page);
  for (const [onglet, nom] of [['speed', 'Vitesse'], ['timer', 'Minuterie']]) {
    await page.locator(`#tts-tab-${onglet}`).tap();
    await page.waitForTimeout(700);
    const m = page.locator(`[role=slider][aria-label="${nom}"]:visible`).first();
    const lire = () => m.evaluate((e) => `${e.getAttribute('aria-valuetext')} (${Math.round(e.scrollLeft)} px)`);
    const o = await m.boundingBox();
    const [x, y] = [o.x + o.width / 2, o.y + o.height / 2];
    dire(`== ${nom}, départ : ${await lire()} ; cadre ${Math.round(o.width)}×${Math.round(o.height)} à ${Math.round(o.y)}`);
    dire('sous le doigt :', await page.evaluate(([x, y]) => {
      const l = [];
      for (let e = document.elementFromPoint(x, y); e && l.length < 14; e = e.parentElement) {
        const cs = getComputedStyle(e);
        l.push(`${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ''}[${cs.touchAction}${/(auto|scroll)/.test(cs.overflowX + cs.overflowY) ? ' défile' : ''}]`);
      }
      return l.join(' < ');
    }, [x, y]));
    const toucher = (type, px) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }] });
    await toucher('touchStart', x + 60);
    for (let k = 1; k <= 12; k++) {
      await toucher('touchMove', x + 60 - k * 12);
      await page.waitForTimeout(24);
    }
    await page.waitForTimeout(250);
    await toucher('touchEnd');
    await page.waitForTimeout(900);
    dire('doigt posé et tiré, 12 crans :', await lire());
    await page.screenshot({ path: `${out}/${onglet}-2-doigt.png` });
    await m.evaluate((e) => e.scrollBy({ left: 60 }));
    await page.waitForTimeout(700);
    dire('roulée par la page, 5 crans :', await lire());
    await m.focus();
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(700);
    dire('5 fois la flèche :', await lire());
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(150);
    }
    await page.waitForTimeout(700);
    dire('5 fois la flèche, sans se presser :', await lire());
    await page.screenshot({ path: `${out}/${onglet}-3-fleches.png` });
  }
  // Taper pendant que la voix lit.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  if (!(await page.evaluate(() => !!document.querySelector('.footer-bar:not(.pointer-events-none)')))) await page.touchscreen.tap(width / 2, height * 0.4);
  await page.waitForTimeout(900);
  await page.locator('.footer-bar button:visible', { hasText: 'Sommaire' }).first().tap();
  await page.waitForTimeout(1500);
  await page.locator('button[title="Afficher la barre de recherche"]:visible').first().tap();
  await page.waitForTimeout(600);
  const champ = page.locator('.sidebar-container input:visible').first();
  await champ.tap();
  const phrases = new Set();
  const texte = 'une curiosité qui ne lâche pas';
  for (const c of texte) {
    await page.keyboard.type(c);
    await page.waitForTimeout(450);
    phrases.add(await page.evaluate(() => document.querySelector('foliate-view')?.renderer?.getContents?.().map(({ overlayer }) => overlayer?.element?.innerHTML?.length ?? 0).join()));
  }
  dire(`== recherche tapée pendant la lecture : « ${await champ.inputValue()} » sur « ${texte} » ; le clavier est à ${await page.evaluate(() => document.activeElement?.tagName)} ; surlignages vus : ${phrases.size}`);
  await page.screenshot({ path: `${out}/recherche-pendant-la-lecture.png` });
} catch (e) {
  dire('ARRÊT', String(e).slice(0, 400));
  await page.screenshot({ path: `${out}/99-arret.png` }).catch(() => {});
}
writeFileSync(`${out}/journal.txt`, journal.join('\n'));
console.log(journal.join('\n'));
await nav.close();
