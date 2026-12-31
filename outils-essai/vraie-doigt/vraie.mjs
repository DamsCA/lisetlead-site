// La vraie version du site, dans les moteurs de Safari et de Chrome : la fenêtre d'accueil de bout en bout (servir.sh doit tourner).
//   NOM=pw MOTEURS="chromium webkit" node vraie.mjs
import * as pw from 'playwright';
import http from 'node:http';
import { mkdirSync } from 'node:fs';
const lire = (u) => new Promise((ok, non) => http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => ok(JSON.parse(d))); }).on('error', non)); // l'image d'iOS 15.4 n'a pas fetch
const { NOM = 'pw', MOTEURS = 'chromium webkit', BASE: B = 'http://localhost:3000', SEULS = '' } = process.env;
const S = `sortie/${NOM}`; mkdirSync(S, { recursive: true });
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneTikTok: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_42.0.0 BytedanceWebview/d8a21c6',
  android: 'Mozilla/5.0 (Linux; Android 15; SM-S928B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  androidTikTok: 'Mozilla/5.0 (Linux; Android 15; SM-S928B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 musical_ly_2024709030 AppName/musical_ly ByteLocale/fr',
  ordinateur: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36',
};
const TAILLES = { iphone: [390, 664], iphoneTikTok: [390, 700], android: [412, 750], androidTikTok: [412, 750], ordinateur: [1366, 680] };
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const DEHORS = /apps\.apple\.com|play\.google\.com|accounts\.google\.com|appleid\.apple\.com|supabase\.co/;
let rates = 0; const note = (nom, vu, bon) => { if (bon === false) rates++; console.log(`${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${vu}`); };
const TOUR = '[aria-label="Découvrir Lis et Lead"]';
const etat = () => {
  const t = document.querySelectorAll('lel-accueil'), a = t[0], r = a && a.shadowRoot, q = (s) => (r ? r.querySelector(s) : null);
  return { combien: t.length, classes: a ? a.className : '', dans: a ? a.parentNode.tagName : '', titre: q('.titre') ? q('.titre').textContent.replace(/\s+/g, ' ') : '', or: q('.or a') ? q('.or a').getAttribute('href') : '',
    voies: r ? [...r.querySelectorAll('.voie .court')].map((x) => x.textContent).join(' ') : '', boutique: r ? /apps\.apple|play\.google/.test(r.innerHTML) : false, attente: q('.attente') ? getComputedStyle(q('.attente')).display : '', occupe: !!q('.occupe'),
    tour: !!document.querySelector('[aria-label="Découvrir Lis et Lead"]'), jamais: !window.__vue, chemin: location.pathname + location.search };
};
const essais = {};
for (const m of MOTEURS.split(' ')) {
  const nav = await pw[m].launch(m === 'chromium' ? { args: ['--mute-audio'] } : {}); console.log(m, nav.version());
  let numero = 0;
  const ouvrir = async (nom, qui, chemin, { retard = 0, avant, sw } = {}) => {
    const id = `${NOM}-${m}-${nom}`.replace(/[^\w-]/g, ''); const [w, h] = TAILLES[qui]; const mobile = qui !== 'ordinateur';
    const n0 = NOM === 'ancien' ? await pw[m].launch() : nav; // le vieux Safari de l'outil se ferme quand on part vers une autre adresse : un navigateur par essai
    const c = await n0.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, locale: 'fr-FR', userAgent: `${UA[qui]} essai-${id}`, ...(NOM === 'ancien' ? {} : { serviceWorkers: sw ? 'allow' : 'block' }) });
    await c.addInitScript(() => { new MutationObserver(() => { if (document.querySelector('lel-accueil')) window.__vue = true; }).observe(document, { childList: true, subtree: true }); });
    if (avant) await c.addInitScript(avant);
    const p = await c.newPage(); p.fautes = []; p.dehors = []; p.id = id; p.nom = nom;
    // Playwright bloque la mémoire hors ligne du site (serviceWorkers), dont l'outil se plaint alors de « waiting » : pas une faute du site.
    const vraie = (x) => sw || !/waiting/.test(x);
    p.on('pageerror', (e) => vraie(String(e)) && p.fautes.push(`page ${String(e).slice(0, 160)}`)); p.on('console', (x) => { if (x.type() === 'error' && /react|hydrat|removeChild|insertBefore|did not match/i.test(x.text())) p.fautes.push(`console ${x.text().slice(0, 200)}`); });
    // Safari : rien n'est retenu en route (l'outil perdrait les compteurs envoyés en quittant la page, et ferme le vieux Safari) ; ces adresses ne répondent pas, /etc/hosts les mène ici.
    if (m === 'chromium') await c.route(DEHORS, (r) => { const u = r.request().url(); if (r.request().isNavigationRequest()) { p.dehors.push(u); return r.fulfill({ status: 204 }); } return r.abort(); });
    else p.on('request', (r) => { if (r.isNavigationRequest() && DEHORS.test(r.url())) p.dehors.push(r.url()); });
    if (retard) await c.route(/_next\/static\/.*\.js/, async (r) => { await pause(retard); await r.continue().catch(() => {}); });
    const t0 = Date.now(); await p.goto(B + chemin, { waitUntil: 'commit' }); p.t0 = t0;
    p.photo = (x) => p.screenshot({ path: `${S}/${m}-${nom}-${x}.png` }).catch(() => {});
    p.voir = () => p.evaluate(etat); p.compte = async () => (await lire(`${B}/__compteurs?id=${id}`)).filter((x) => x.e !== 'erreur_js' || vraie(x.p)).map((x) => x.e);
    p.fenetre = async (ms = 25000) => { await p.waitForSelector('lel-accueil .fenetre', { state: 'visible', timeout: ms }); return Date.now() - t0; };
    p.pret = async (ms = 60000) => { await p.waitForFunction(() => { const a = document.querySelector('lel-accueil'); return a && !/attend/.test(a.className); }, null, { timeout: ms }); return Date.now() - t0; };
    p.fin = async () => { await c.close().catch(() => {}); if (n0 !== nav) await n0.close().catch(() => {}); }; return p;
  };
  const fois = (l, e) => l.filter((x) => x === e).length;
  const faire = async (nom, f) => { if (SEULS && !nom.includes(SEULS)) return; const debut = Date.now(); try { await f(nom); } catch (e) { note(`${m} ${nom}`, String(e).split('\n')[0].slice(0, 220), false); } essais[`${m} ${nom}`] = Date.now() - debut; };
  const travaux = [];
  // 1. La visite, sur chaque appareil : la fenêtre vient vite, survit au site, puis « Plus tard » ouvre la visite guidée.
  for (const qui of Object.keys(UA)) travaux.push([`visite-${qui}`, async (nom) => {
    const p = await ouvrir(nom, qui, '/'); const n = `${m} ${qui}`; const hote = /TikTok/.test(qui);
    const t1 = await p.fenetre(); await pause(900); await p.photo('1-avant-le-site'); const e0 = await p.voir(); const t2 = await p.pret(); await pause(3200); const e = await p.voir(); await p.photo('2-site-pret');
    note(`${n}, la fenêtre`, `${t1} ms, le site ${t2} ms`, t1 <= t2); note(`${n}, seule et en place`, `${e.combien} dans ${e.dans}, « ${e.titre} »`, e.combien === 1 && e.dans === 'BODY' && /3 livres offerts dans l’appli/.test(e.titre) && e.titre === e0.titre);
    note(`${n}, le bouton doré mène`, e.or, qui === 'iphone' ? /apps\.apple\.com/.test(e.or) : qui === 'android' ? /play\.google\.com/.test(e.or) : e.or === '/appli');
    note(`${n}, s'inscrire sur le site`, e.voies, e.voies === { iphone: 'Apple Google E-mail', iphoneTikTok: 'Apple E-mail', android: 'Google E-mail', androidTikTok: 'E-mail', ordinateur: 'Google Apple E-mail' }[qui]); if (hote) note(`${n}, aucune adresse de boutique`, e.boutique, !e.boutique);
    let k = await p.compte(); note(`${n}, comptés`, k.join(' '), fois(k, 'vue') === 1 && fois(k, 'invitation_vue') === 1 && fois(k, 'invitation_appli') === (hote ? 1 : 0) && fois(k, 'erreur_js') === 0);
    await p.click('lel-accueil .plus-tard'); await p.waitForSelector(TOUR, { timeout: 9000 }); await pause(900); const f = await p.voir(); await p.photo('3-visite-guidee'); note(`${n}, « Plus tard » → la visite guidée`, `${f.combien} fenêtre, visite ${f.tour}`, f.combien === 0 && f.tour);
    await p.click(`${TOUR} .tuto-passer`); await pause(2600); const g = await p.voir(); k = await p.compte(); note(`${n}, puis plus rien`, `${g.combien} fenêtre, visite ${g.tour}, fermée ×${fois(k, 'invitation_fermee')}`, g.combien === 0 && !g.tour && fois(k, 'invitation_fermee') === 1); await p.photo('4-bibliotheque');
    await p.reload({ waitUntil: 'commit' }); await pause(6000); const h = await p.voir(); note(`${n}, rechargée : elle ne revient pas`, h.jamais, h.jamais && h.combien === 0);
    note(`${n}, erreurs`, p.fautes.join(' | ') || 'aucune', !p.fautes.length); await p.fin();
  }]);
  // 2. Avant que le site soit là (ses programmes arrivent 6 s plus tard).
  travaux.push(['tot-plus-tard', async (nom) => {
    const p = await ouvrir(nom, 'iphone', '/', { retard: 6000 }); await p.fenetre(); await pause(700); await p.click('lel-accueil .plus-tard'); await pause(700); const e = await p.voir(); await p.photo('1-on-attend');
    note(`${m} fermée avant le site : on attend`, `${e.classes}, message ${e.attente}`, /fermee/.test(e.classes) && /attend/.test(e.classes) && e.attente === 'flex');
    await p.waitForSelector(TOUR, { timeout: 90000 }); await pause(1000); const f = await p.voir(); await p.photo('2-visite-guidee'); const k = await p.compte();
    note(`${m} puis la visite guidée`, `${f.combien} fenêtre, visite ${f.tour}, ${k.join(' ')}`, f.combien === 0 && f.tour && fois(k, 'vue') === 1 && fois(k, 'invitation_vue') === 1 && fois(k, 'invitation_fermee') === 1); note(`${m} tôt, erreurs`, p.fautes.join(' | ') || 'aucune', !p.fautes.length); await p.fin();
  }]);
  for (const [qui, geste, attendu] of [['android', 'google', 'accounts.google.com'], ['iphone', 'apple', 'appleid.apple.com']]) travaux.push([`tot-${geste}`, async (nom) => {
    const p = await ouvrir(nom, qui, '/', { retard: 6000 }); await p.fenetre(); await pause(600); await p.click(`lel-accueil [data-geste="${geste}"]`); await pause(300); const e = await p.voir(); await p.photo('1-roue'); const avant = p.dehors.length;
    for (let i = 0; i < 180 && !p.dehors.length; i++) await pause(500); await pause(500); const k = await p.compte(); note(`${m} ${geste} touché avant le site`, `roue ${e.occupe}, puis ${(p.dehors[0] || 'rien').slice(0, 60)}, ${avant} avant, ${k.join(' ')}`, e.occupe && !avant && (p.dehors[0] || '').includes(attendu) && p.dehors.length === 1 && fois(k, `invitation_${geste}`) === 1); await p.fin();
  }]);
  // 3. Les chemins vers l'extérieur, le site prêt.
  for (const [qui, choix, attendu, compte] of [['iphone', '.or .bouton', 'apps.apple.com', 'invitation_app_store'], ['android', '.or .bouton', 'play.google.com', 'invitation_play'], ['android', '[data-geste="google"]', 'accounts.google.com', 'invitation_google'], ['ordinateur', '[data-geste="apple"]', 'appleid.apple.com', 'invitation_apple']]) travaux.push([`vers-${compte}`, async (nom) => {
    const p = await ouvrir(nom, qui, '/'); await p.fenetre(); await p.pret(); await p.click(`lel-accueil ${choix}`); for (let i = 0; i < 20 && !p.dehors.length; i++) await pause(300); await pause(600); const e = await p.voir().catch((x) => { if (NOM !== 'ancien') throw x; return { combien: 1 }; }); const k = await p.compte();
    note(`${m} ${compte}`, `${(p.dehors[0] || 'rien').slice(0, 70)}, comptés ${k.filter((x) => x !== 'vue').join(' ')}`, (p.dehors[0] || '').includes(attendu) && p.dehors.length === 1 && fois(k, compte) === 1 && e.combien === 1); await p.fin();
  }]);
  travaux.push(['tiktok-appli', async (nom) => {
    const p = await ouvrir(nom, 'iphoneTikTok', '/'); await p.fenetre(); await p.click('lel-accueil .or .bouton'); await p.waitForURL('**/appli', { timeout: 15000 }); await pause(900); await p.photo('1-page-appli'); const k = await p.compte(); note(`${m} TikTok : le bouton doré ouvre /appli`, k.join(' '), fois(k, 'invitation_page_appli') === 1 && fois(k, 'vue') === 2); await p.fin();
  }]);
  // 4. L'e-mail, puis le retour ; et l'arrivée par la page d'inscription, sans rechargement.
  travaux.push(['email', async (nom) => {
    const p = await ouvrir(nom, 'iphone', '/'); await p.fenetre(); await p.pret(); await p.click('lel-accueil .voie[href]'); await p.waitForURL('**/auth?inscription=1', { timeout: 20000 }); await p.waitForSelector('input[type=email]', { timeout: 40000 }); await p.photo('1-inscription'); const k = await p.compte();
    await p.goBack({ waitUntil: 'commit' }); await p.fenetre(); await pause(4500); const e = await p.voir(); await p.photo('2-retour'); note(`${m} E-mail → l'inscription → retour`, `${e.chemin}, ${e.combien} fenêtre, ${k.filter((x) => /invit/.test(x)).join(' ')}`, e.combien === 1 && fois(k, 'invitation_email') === 1); await p.fin();
  }]);
  travaux.push(['par-inscription', async (nom) => {
    const p = await ouvrir(nom, 'android', '/auth?inscription=1&redirect=/library'); await p.waitForSelector('input[type=email]', { timeout: 40000 }); const a = await p.voir(); await pause(1500); await p.click('button.fixed.left-6', { timeout: 9000 }); await p.waitForURL('**/library**', { timeout: 20000 });
    await p.fenetre(30000); await pause(1200); const e = await p.voir(); await p.photo('1-bibliotheque'); const k = await p.compte(); note(`${m} de l'inscription à la bibliothèque, sans rechargement`, `avant ${a.combien}, après ${e.combien} (${e.classes}), ${k.join(' ')}`, a.combien === 0 && e.combien === 1 && !/attend/.test(e.classes) && fois(k, 'invitation_vue') === 1 && fois(k, 'vue') === 2 && !p.fautes.length); if (p.fautes.length) note(nom, p.fautes.join(' | ')); await p.fin();
  }]);
  // 5. Qui ne doit pas la voir, et le visage « sur le site ».
  travaux.push(['connecte', async (nom) => { const p = await ouvrir(nom, 'iphone', '/', { avant: () => { localStorage.setItem('token', 'x'); localStorage.setItem('user', '{"id":"x"}'); } }); await pause(2500); const e = await p.voir(); note(`${m} un lecteur connecté ne la voit pas`, e.jamais, e.jamais); await p.fin(); }]);
  travaux.push(['livre', async (nom) => { const p = await ouvrir(nom, 'iphone', '/library?livre=alice'); await pause(1500); const e = await p.voir(); note(`${m} venu pour un livre : pas à l'arrivée`, e.jamais, e.jamais); await p.fin(); }]);
  travaux.push(['site', async (nom) => {
    const p = await ouvrir(nom, 'iphone', '/?site=1'); await p.fenetre(); await p.pret(); await pause(600); const e = await p.voir(); await p.photo('1'); await p.goto(`${B}/`, { waitUntil: 'commit' }); await p.fenetre(); const f = await p.voir(); note(`${m} « lire sur le site » : l'inscription d'abord, et ça reste`, `${e.titre} / ${f.titre}`, /sur le site/.test(e.titre) && /site/.test(e.classes) && /sur le site/.test(f.titre)); await p.fin();
  }]);
  travaux.push(['library', async (nom) => { const p = await ouvrir(nom, 'android', '/library'); const t = await p.fenetre(); await p.pret(); await pause(2500); const e = await p.voir(); note(`${m} /library aussi`, `${t} ms, ${e.combien}`, e.combien === 1); await p.fin(); }]);
  // La page des statistiques de Damien, avec des chiffres d'essai : les nouvelles étapes.
  if (m === 'chromium') for (const qui of ['android', 'ordinateur']) travaux.push([`stats-${qui}`, async (nom) => {
    const p = await ouvrir(nom, qui, '/robots.txt', { avant: () => { localStorage.setItem('token', 'x'); localStorage.setItem('user', '{"id":"x"}'); } }); const j = ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31'];
    const faux = { jours: 7, entonnoir: { visiteurs: 120, invitation: 64, clic: 21, inscrits: 12 }, boutiques: { touchees: 18, ouvertes: 15 }, par_jour: j.map((jour, i) => ({ jour, visiteurs: 20 + 7 * i, clics_inscription: 3 + i, inscriptions: 1 + i })), inscrits: [], provenances: [{ provenance: 'TikTok', visiteurs: 40 }], appareils: [{ appareil: 'iPhone', visiteurs: 60 }], pays: [{ pays: 'FR', visiteurs: 70 }], argent: { abonnes: 0, encaisse: 0, abonnements: [], paiements: [] },
      derniers: ['invitation_vue', 'invitation_app_store', 'invitation_app_store_parti', 'invitation_play_parti', 'invitation_page_appli', 'appli_qr', 'invitation_google', 'invitation_email', 'fr_page_vue', 'fr_commander_haut'].map((evenement, i) => ({ heure: `2026-12-31T03:${10 + i}:00Z`, evenement, chemin: '/', provenance: 'TikTok', appareil: 'iPhone', pays: 'FR' })) };
    await p.context().route('**/api/stats/resume**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(faux) })); await p.goto(`${B}/stats`, { waitUntil: 'commit' });
    await p.waitForSelector('text=Sont allés vers l’appli', { timeout: 40000 }); await pause(1200); const t = await p.evaluate(() => document.body.innerText); await p.screenshot({ path: `${S}/${m}-${nom}.png`, fullPage: true });
    note(`${m} ${nom}`, (t.match(/Visiteurs[\s\S]{0,220}Se sont inscrits[^\n]*/i) || [t.slice(0, 200)])[0].replace(/\s+/g, ' '), /pour 15 d’entre eux/.test(t.replace(/\s+/g, ' ')) && /a scanné le code/.test(t)); await p.fin();
  }]);
  // Témoins : qui ferme le vieux Safari de l'outil, notre page ou l'outil ? Même geste sur une page vide et sur les nôtres : 4 s après, puis une fois la page refermée.
  if (NOM === 'ancien') for (const [quoi, chemin, choix] of [['une page vide', '/robots.txt', ''], ['une page vide, bis', '/robots.txt', ''], ['la fenêtre', '/', 'lel-accueil .or .bouton'], ['la fenêtre, bis', '/', 'lel-accueil .or .bouton'], ['/appli', '/appli', '.or a, a.bouton']]) travaux.push([`temoin ${quoi}`, async () => {
    const n0 = await pw[m].launch(); let ferme = 0; n0.on('disconnected', () => { ferme = Date.now(); }); const c = await n0.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, userAgent: `${UA.iphone} essai-temoin` }); const p = await c.newPage(); let parti = 0; p.on('request', (r) => { if (r.isNavigationRequest() && DEHORS.test(r.url())) parti++; });
    await p.goto(B + chemin); if (choix) { await p.waitForSelector(choix, { timeout: 25000 }); await pause(5000); } else await p.setContent('<a id="a" href="https://apps.apple.com/x">x</a>');
    const t0 = Date.now(); await p.click(choix || '#a').catch(() => {}); await pause(4000); const la = await p.evaluate(() => document.readyState).catch((e) => String(e).split('\n')[0].slice(0, 70)); const f = ferme ? `fermé après ${ferme - t0} ms` : 'ouvert';
    await c.close().catch(() => {}); let suite = 'un autre s’ouvre'; try { const d = await n0.newContext(); await (await d.newPage()).goto(`${B}/robots.txt`); } catch (e) { suite = String(e).split('\n')[0].slice(0, 90); }
    note(`${m} TÉMOIN ${quoi}`, `départs ${parti} ; 4 s après : navigateur ${f}, page ${la} ; la page refermée : ${suite}`); await n0.close().catch(() => {});
  }]);
  if (m === 'chromium') travaux.push(['service', async (nom) => {
    const p = await ouvrir(nom, 'android', '/', { sw: true }); await p.fenetre(); await p.pret(); await pause(5000); const c = p.context(); const q = await c.newPage(); await q.goto(`${B}/library`, { waitUntil: 'commit' }); await q.waitForSelector('lel-accueil .fenetre', { state: 'visible', timeout: 20000 }); await pause(5000); const e = await q.evaluate(etat); note(`${m} deuxième visite, le site gardé en mémoire`, `${e.combien}, erreurs ${p.fautes.join(' | ') || 'aucune'}`, e.combien === 1 && !p.fautes.length); await p.fin();
  }]);
  const file = [...travaux]; await Promise.all([0, 1, 2].map(async () => { while (file.length) { const [nom, f] = file.shift(); await faire(nom, f); } })); await nav.close();
}
console.log('durées', Object.entries(essais).map(([k, v]) => `${k} ${Math.round(v / 1000)}s`).join(', '));
console.log(rates ? `${rates} point(s) à revoir` : 'TOUT EST BON'); process.exit(rates ? 1 : 0);
