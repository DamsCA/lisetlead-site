// ESSAI seulement : le mois guide, du premier ecran au programme, dans le navigateur d'un
// vieil iPhone (WebKit d'alors, livre avec Playwright). La boutique est imitee.
import { webkit, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
const { BASE, NOM } = process.env; const S = `sortie/${NOM}`; mkdirSync(S, { recursive: true });
const nav = await webkit.launch();
const ctx = await nav.newContext({ ...devices['iPhone SE'], locale: 'fr-FR', ignoreHTTPSErrors: true });
await ctx.addInitScript(() => { try { localStorage.setItem('lel-moi', '1'); } catch {} });
await ctx.route(/\/api\/stats\//, (r) => r.abort());
const page = await ctx.newPage(); page.setDefaultTimeout(20000);
let e = []; page.on('pageerror', (x) => e.push('ERREUR ' + x.message.split('\n')[0] + ' @ ' + String(x.stack || '').split('\n').filter((l) => /_next|blob|worker/.test(l)).slice(0, 3).map((l) => l.trim().replace(/https?:\/\/[^/]+\/_next\/static\/chunks\//, '')).join(' < ')));
page.on('console', (m) => { if (m.type() === 'error' && !/stats|Failed to load resource|blocked/.test(m.text())) e.push('console ' + m.text().split('\n')[0]); });
const dit = (t) => console.log(`[${NOM} WebKit ${nav.version()}] ${t}`);
const dors = (s) => page.waitForTimeout(s * 1000);
let n = 0; let non = 0;
const vue = async (quoi) => {
  await page.screenshot({ path: `${S}/${String(++n).padStart(2, '0')}-${quoi}.png` }).catch(() => {});
  const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 170)).catch((x) => 'page muette ' + x.message.slice(0, 60));
  dit(`${quoi} : ${t || '(rien)'}`); for (const x of new Set(e)) dit(`   ${x.slice(0, 420)}`); e = [];
};
const juge = (quoi, bon, detail = '') => { if (!bon) non++; dit(`${bon ? 'OK ' : 'NON'} ${quoi}${detail ? ' : ' + detail : ''}`); };
const voir = (t, s = 15) => page.locator(`text=${t}`).first().waitFor({ state: 'visible', timeout: s * 1000 }).then(() => true, () => false);
const toucher = async (t) => page.locator('button:visible', { hasText: t }).first().click();
const etat = () => page.evaluate(() => {
  const r = document.querySelector('.lel-barre'); const m = (r?.getAttribute('aria-valuetext') ?? '').match(/^(\d+):(\d+)/);
  const b = [...document.querySelectorAll('button[aria-label]')].map((x) => x.getAttribute('aria-label')).find((x) => x === 'Pause' || x === 'Écouter');
  return { s: m ? Number(m[1]) * 60 + Number(m[2]) : null, texte: r?.getAttribute('aria-valuetext') ?? null, bouton: b ?? null, alerte: document.querySelector('[role=alert]')?.innerText?.replace(/\s+/g, ' ') ?? null };
});
const bouton = async (nom) => page.locator(`button[aria-label="${nom}"]`).first().click();
try {
  await page.goto(BASE + '/library', { waitUntil: 'load' });
  juge('la question', await voir('Qu’est-ce qui vous empêche de lire', 40), new URL(page.url()).pathname); await dors(2); await vue('question');
  await toucher('Je n’ai pas le temps'); juge('la promesse', await voir('Moins de dix minutes par jour suffisent')); await dors(1.5); await vue('promesse');
  await toucher('Écouter la première séance'); juge('la seance', await voir('Séance 1 sur 30')); await dors(8);
  let a = await etat(); dit('   ' + JSON.stringify(a)); await vue('seance');
  if (a.bouton === 'Écouter') { await bouton('Écouter'); await dors(6); a = await etat(); dit('   ' + JSON.stringify(a)); }
  await dors(5); let b = await etat(); const lit = b.s > a.s && b.bouton === 'Pause';
  juge('la voix avance', lit, `${a.texte} puis ${b.texte}, bouton ${b.bouton}${b.alerte ? ', ' + b.alerte : ''}`);
  if (lit) {
    await bouton('Pause'); await dors(1.5); a = await etat(); await dors(5); b = await etat();
    juge('la pause tient', a.s === b.s && b.bouton === 'Écouter', `${a.texte} puis ${b.texte}, bouton ${b.bouton}`);
    await bouton('Écouter'); await dors(6); a = await etat();
    juge('elle reprend', a.s > b.s && a.bouton === 'Pause', `${b.texte} puis ${a.texte}, bouton ${a.bouton}`);
    await page.locator('button[aria-label^="Avancer"]').first().click(); await dors(4); b = await etat();
    juge('avancer de 15 secondes', b.s >= a.s + 15, `${a.texte} puis ${b.texte}`);
    // La barre, amenee tout pres de la fin : la seance se termine d'elle-meme.
    await page.locator('.lel-barre').evaluate((r) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(r, String(Number(r.max) - 5)); r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
    await dors(4); b = await etat().catch(() => null); dit('   vers la fin : ' + JSON.stringify(b));
    juge('la seance finit seule', await voir('À faire aujourd’hui', 30));
  }
  if (!(await voir('À faire aujourd’hui', 1))) { await toucher('J’ai lu la séance'); juge('l’action du jour, a la main', await voir('À faire aujourd’hui')); }
  await dors(1.5); await vue('action'); await toucher('Continuer');
  juge('l’offre', await voir('Ouvrez les 30 séances')); await dors(3); await vue('offre');
  await page.locator('main, body').first().evaluate(() => { for (const x of document.querySelectorAll('*')) if (x.scrollHeight > x.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(x).overflowY)) x.scrollTop = 9999; }); await dors(1); await vue('offre-bas');
  await toucher('Continuer gratuitement'); await dors(3); await vue('apres-offre');
  juge('le programme', await voir('Séance 2', 8) || await voir('30 séances', 3)); 
  // La bibliotheque, puis le retour au mois.
  const lien = page.locator('button:visible, a:visible', { hasText: /ma bibliothèque/i }).first();
  if (await lien.count()) { await lien.click(); await dors(6); await vue('bibliotheque'); juge('la bibliotheque', /library/.test(page.url()), new URL(page.url()).pathname); }
} catch (x) { non++; dit('NON ' + x.message.split('\n')[0]); await vue('bloque'); }
dit(`FIN ${non} NON`); await nav.close();
