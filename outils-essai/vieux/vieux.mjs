// ESSAI seulement : le site dans le navigateur d'un vieil iPhone (WebKit d'alors, livre
// avec Playwright). Le compteur d'audience est coupe.
import { webkit, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
const { BASE, NOM } = process.env; const S = `sortie/${NOM}`; mkdirSync(S, { recursive: true });
const nav = await webkit.launch();
const ctx = await nav.newContext({ ...devices['iPhone 12'], locale: 'fr-FR', ignoreHTTPSErrors: true });
await ctx.addInitScript(() => { try { localStorage.setItem('lel-moi', '1'); } catch {} });
await ctx.route(/\/api\/stats\//, (r) => r.abort());
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
let e = []; page.on('pageerror', (x) => e.push('ERREUR ' + x.message.split('\n')[0] + ' @ ' + String(x.stack || '').split('\n').filter((l) => /_next|blob|worker/.test(l)).slice(0, 4).map((l) => l.trim().replace(/https?:\/\/[^/]+\/_next\/static\/chunks\//, '')).join(' < ')));
page.on('console', (m) => { if (m.type() === 'error' && !/stats|Failed to load resource|blocked/.test(m.text())) e.push('console ' + m.text().split('\n')[0]); });
const dit = (t) => console.log(`[${NOM} WebKit ${nav.version()}] ${t}`);
let n = 0;
const vue = async (quoi) => {
  await page.screenshot({ path: `${S}/${String(++n).padStart(2, '0')}-${quoi}.png` }).catch(() => {});
  const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 150)).catch((x) => 'page muette ' + x.message.slice(0, 60));
  dit(`${quoi} : ${t || '(rien)'}`); for (const x of new Set(e)) dit(`   ${x.slice(0, 420)}`); e = [];
};
for (const p of ['/', '/library', '/liens', '/guide', '/defi', '/auth', '/user']) {
  await page.goto(BASE + p, { waitUntil: 'load' }).catch((x) => dit(`${p} ${x.message.split('\n')[0]}`));
  await page.waitForTimeout(6000); await vue('page' + p.replace(/\//g, '-'));
}
// Un livre du telephone : l'ajouter, puis l'ouvrir.
await page.goto(BASE + '/library', { waitUntil: 'load' }); await page.waitForTimeout(6000);
for (let i = 0; i < 6; i++) { // les fenetres d'accueil
  const b = page.locator('button:visible', { hasText: /plus tard|passer|fermer|commencer|compris|non merci|continuer|c.est parti|d.accord/i }).first();
  if (!(await b.count())) break; await b.click({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(900);
}
await vue('bibliotheque');
try {
  const [choix] = await Promise.all([page.waitForEvent('filechooser', { timeout: 15000 }), page.locator('button:visible', { hasText: /importer des livres/i }).first().click()]);
  await choix.setFiles('livre.epub'); await page.waitForTimeout(8000); await vue('livre-ajoute');
  if (!/reader/.test(page.url())) await page.locator('.book-item, [role=button]:has-text("Livre d")').first().click().catch((x) => dit('clic : ' + x.message.split('\n')[0]));
  await page.waitForTimeout(12000); dit('adresse : ' + page.url().replace(/ids=\w+/, 'ids=…')); await vue('livre-ouvert');
  const texte = await Promise.all(page.frames().map((f) => f.evaluate(() => document.body?.innerText?.slice(0, 80) ?? '').catch(() => '')));
  dit(/premier chapitre/i.test(texte.join(' ')) ? 'OK  le livre est ouvert, le texte est la' : 'NON le texte du livre n’est pas la : ' + JSON.stringify(texte).slice(0, 200));
} catch (x) { dit('NON ' + x.message.split('\n')[0]); await vue('bloque'); }
await nav.close();
