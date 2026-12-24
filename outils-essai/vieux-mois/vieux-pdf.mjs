// ESSAI seulement : un PDF ajoute puis ouvert dans le navigateur d'un vieil iPhone.
import { webkit, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
const { BASE, NOM } = process.env; const S = `sortie/${NOM}`; mkdirSync(S, { recursive: true });
const nav = await webkit.launch();
const ctx = await nav.newContext({ ...devices['iPhone SE'], locale: 'fr-FR', ignoreHTTPSErrors: true });
await ctx.addInitScript(() => { try { localStorage.setItem('lel-moi', '1'); localStorage.setItem('lel-mois', JSON.stringify({})); sessionStorage.setItem('lel-mois-ouvert', '1'); } catch {} });
await ctx.route(/\/api\/stats\//, (r) => r.abort());
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
let e = []; page.on('pageerror', (x) => e.push('ERREUR ' + x.message.split('\n')[0]));
page.on('console', (m) => { if (m.type() === 'error' && !/stats|Failed to load resource|blocked|Stripe|Access-Control/.test(m.text())) e.push('console ' + m.text().split('\n')[0]); });
const dit = (t) => console.log(`[${NOM} WebKit ${nav.version()}] ${t}`);
let n = 0;
const vue = async (quoi) => {
  await page.screenshot({ path: `${S}/pdf-${++n}-${quoi}.png` }).catch(() => {});
  const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 170)).catch((x) => 'page muette ' + x.message.slice(0, 60));
  dit(`${quoi} : ${t || '(rien)'}`); for (const x of new Set(e)) dit(`   ${x.slice(0, 300)}`); e = [];
};
try {
  await page.goto(BASE + '/library', { waitUntil: 'load' }); await page.waitForTimeout(7000);
  for (let i = 0; i < 6; i++) {
    const b = page.locator('button:visible', { hasText: /plus tard|passer|fermer|commencer|compris|non merci|continuer|c.est parti|d.accord|déjà mes livres/i }).first();
    if (!(await b.count())) break; await b.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(1500);
  }
  await vue('bibliotheque');
  const [choix] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), page.locator('button:visible', { hasText: /importer des livres/i }).first().click()]);
  await choix.setFiles('vieux.pdf'); await page.waitForTimeout(9000); await vue('ajoute');
  if (!/reader/.test(page.url())) await page.locator('.book-item').first().click().catch((x) => dit('clic : ' + x.message.split('\n')[0]));
  await page.waitForTimeout(12000); dit('adresse : ' + new URL(page.url()).pathname.slice(0, 20)); await vue('ouvert');
  const texte = (await Promise.all(page.frames().map((f) => f.evaluate(() => document.body?.innerText?.replace(/\s+/g, ' ').slice(0, 160) ?? '').catch(() => '')))).join(' | ');
  dit(/première phrase du document/i.test(texte) ? 'OK  le PDF est ouvert, son texte est la' : 'NON le texte du PDF n’est pas la : ' + texte.slice(0, 260));
} catch (x) { dit('NON ' + x.message.split('\n')[0]); await vue('bloque'); }
await nav.close();
