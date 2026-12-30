// Dans les moteurs de Safari (récent, puis celui d'iOS 15.4) et de Chrome : photos à plusieurs moments, puis les gestes.
import * as pw from 'playwright';
const { NOM, MOTEURS } = process.env; const B = 'http://127.0.0.1:8000';
const note = (nom, vu, bon) => console.log(`${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${NOM} ${nom} : ${vu}`);
const figer = (p, ms) => p.evaluate((x) => { document.getAnimations().forEach((a) => { a.pause(); a.currentTime = x; }); }, ms);
for (const m of MOTEURS.split(' ')) {
  const nav = await pw[m].launch(); console.log(m, nav.version());
  const ouvrir = async (chemin, w, h) => {
    const c = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR' });
    const p = await c.newPage(); p.erreurs = []; p.on('pageerror', (e) => p.erreurs.push(String(e).slice(0, 200)));
    await p.route(/apps\.apple\.com|play\.google\.com/, (r) => { p.boutique = r.request().url(); return m === 'chromium' ? r.fulfill({ status: 204 }) : r.abort(); });
    await p.goto(B + chemin, { waitUntil: 'load' }); return p;
  };
  // Les images
  for (const [nom, chemin, w, h, T] of [
    ['liens-iphone', '/liens?n=iphoneTikTok', 390, 700, [500, 1700, 2700, 8000]], ['liens-petit', '/liens?n=iphoneTikTok', 375, 560, [8000]],
    ['janvier', '/liens?n=iphoneTikTok&t=2027-01-05', 430, 800, [8000]], ['appli-iphone', '/appli?n=iphone', 390, 664, [500, 8000]], ['appli-android', '/appli?n=android', 412, 780, [500, 8000]],
  ]) {
    const p = await ouvrir(chemin, w, h); await p.waitForTimeout(400);
    for (const x of T) { await figer(p, x); await p.screenshot({ path: `sortie/${NOM}-${m}-${nom}-${x}.png` }); }
    const v = await p.evaluate(() => ({ large: document.documentElement.scrollWidth, vue: innerWidth, bouton: Math.round(document.querySelector('.bouton').getBoundingClientRect().bottom), haut: innerHeight, police: document.fonts.check('800 20px Bricolage') }));
    note(nom, JSON.stringify(v), v.large <= v.vue && v.bouton <= v.haut && v.police && !p.erreurs.length); if (p.erreurs.length) note(nom, p.erreurs.join(' | '), false);
    if (nom === 'liens-iphone') { await p.evaluate(() => scrollTo(0, 9999)); await p.waitForTimeout(200); await p.screenshot({ path: `sortie/${NOM}-${m}-${nom}-bas.png` }); }
    await p.context().close();
  }
  // Les gestes : TikTok → /appli → la boutique, puis l'aide quand rien ne s'ouvre
  let p = await ouvrir('/liens?n=iphoneTikTok', 390, 700); await p.waitForTimeout(300);
  await p.tap('.bouton'); await p.waitForTimeout(900); note('TikTok, le bouton doré', new URL(p.url()).pathname, new URL(p.url()).pathname === '/appli'); await p.context().close();
  for (const [nom, n, attendu, attente] of [['iPhone', 'iphone', 'apps.apple.com', 4600], ['Android', 'android', 'play.google.com', 4600], ['iPhone resté dans TikTok', 'iphoneTikTok', 'apps.apple.com', 1800]]) {
    p = await ouvrir(`/appli?n=${n}`, 390, 700); await p.waitForTimeout(300); await p.tap('.bouton'); await p.waitForTimeout(attente);
    const aide = await p.evaluate(() => { const f = document.getElementById('fiche'); return f && !f.hidden ? document.getElementById('fiche-titre').textContent : ''; }).catch((e) => String(e).slice(0, 80));
    note(`${nom}, la boutique demandée`, p.boutique, (p.boutique || '').includes(attendu)); note(`${nom}, rien ne s'ouvre : l'aide`, aide, /cherchez/.test(aide));
    await p.waitForTimeout(500); await p.screenshot({ path: `sortie/${NOM}-${m}-aide-${n}.png` });
    if (/cherchez/.test(aide)) { await p.tap('#copier'); await p.waitForTimeout(300); note(`${nom}, copier le nom`, await p.evaluate(() => document.getElementById('copier').textContent)); await p.tap('.croix'); note(`${nom}, la croix ferme`, '', await p.evaluate(() => document.getElementById('fiche').hidden)); }
    await p.context().close();
  }
  // Animations réduites : tout est en place
  const c = await nav.newContext({ viewport: { width: 390, height: 700 }, deviceScaleFactor: 2, isMobile: true, reducedMotion: 'reduce' }); p = await c.newPage(); await p.goto(`${B}/liens?n=iphoneTikTok`); await p.waitForTimeout(400); await p.screenshot({ path: `sortie/${NOM}-${m}-calme.png` });
  await nav.close();
}
