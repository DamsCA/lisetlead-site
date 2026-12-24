// Les ecrans renouveles sans passer par la boutique, sur un vrai Android simule, avec la vraie
// adresse : lisetlead.com/ecrans/. Le PC met en ligne chaque paquet quand on le lui signale.
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`;
const { BON, CASSE, ENCORE, GITHUB_REPOSITORY: DEPOT, GITHUB_SHA: COMMIT } = process.env;
const S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c);
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
let np = 0;
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${String(++np).padStart(2, '0')}-${n}.png`, r.stdout); };
const R = []; let rates = 0;
const note = (nom, vu, bon) => { if (bon === false) rates++; const l = `${new Date().toISOString().slice(11, 19)} ${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`; R.push(l); console.log(l); };
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(5000, () => q.destroy(new Error('muet'))); });
let ws, n = 1; const att = new Map(), erreurs = [];
const envoie = (method, params = {}) => new Promise((ok) => { const id = n++; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const entendre = (m) => {
  if (m.method === 'Runtime.exceptionThrown') erreurs.push((m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 200));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') erreurs.push(`${m.params.entry.source} ${m.params.entry.text}`.slice(0, 300));
};
async function connecter() {
  try { ws?.close(); } catch {}
  for (let i = 0; i < 60; i++) {
    const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0];
    if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try {
        const p = (await json('/json/list')).find((x) => x.type === 'page' && /tauri/.test(x.url));
        if (p) {
          ws = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${p.id}`);
          await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('ws')); });
          ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } else entendre(m); };
          await envoie('Runtime.enable'); await envoie('Log.enable'); await envoie('Page.enable');
          return p.url;
        }
      } catch {}
    }
    await dors(700);
  }
  throw new Error('pas de page');
}
const js = (e, d = 15000) => Promise.race([envoie('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }).then((m) => m.result?.exceptionDetails ? 'EXC ' + (m.result.exceptionDetails.exception?.description || '').slice(0, 300) : m.result?.result?.value), dors(d).then(() => 'DELAI')]);
const jusqua = async (f, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v && v !== 'DELAI') return v; if (Date.now() - t > ms) return null; await dors(700); } };
const ecran = () => js('document.body.innerText').then((t) => String(t || '').replace(/\s+/g, ' ').trim());
const QUESTION = 'Qu’est-ce qui vous empêche de lire';
const vivante = (ms = 25000) => jusqua(async () => (await ecran()).includes(QUESTION), ms);
const etat = () => js("window.__TAURI_INTERNALS__.invoke('ecrans_etat')");
const carnet = () => { try { return JSON.parse(sh(`cat /data/data/${PKG}/ecrans/carnet.json`)); } catch { return null; } };
const reseau = (oui) => { sh(`svc wifi ${oui ? 'enable' : 'disable'}`); sh(`svc data ${oui ? 'enable' : 'disable'}`); };
const enLigne = () => fetch(`https://lisetlead.com/ecrans/1/android.json?${Date.now()}`).then((r) => r.json()).then((j) => j.version, () => null);
const ouvrir = async () => { sh(`am force-stop ${PKG}`); await dors(1200); erreurs.length = 0; sh(`am start -n ${ACT}`); await connecter(); };
/** Demande un paquet au PC, et attend qu'il soit vraiment en ligne. */
const demander = async (nom, version) => {
  spawnSync('gh', ['api', `repos/${DEPOT}/statuses/${COMMIT}`, '-f', 'state=success', '-f', `context=ecrans-${nom}`], { encoding: 'utf8' });
  const la = await jusqua(async () => (await enLigne()) === +version, 420000);
  note(`en ligne : ${nom}`, String(await enLigne()), !!la);
  if (!la) throw new Error(`${nom} n'est jamais arrive en ligne`);
};
/** Ouvre l'appli, et la laisse chercher en arriere-plan. */
const laisserChercher = async (version) => jusqua(async () => (await etat())?.prete === +version, 45000);

try {
  adb('root'); await dors(2500); adb('wait-for-device');
  sh('wm size 720x1560'); sh('wm density 280'); sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`);
  reseau(false);
  for (let vu = '', t = Date.now(), t0 = t; Date.now() - t < 25000 && Date.now() - t0 < 120000; await dors(3000)) { const p = sh('pidof com.google.android.gms.persistent').trim(); if (p !== vu) { vu = p; t = Date.now(); } }
  sh('logcat -G 8M'); sh('logcat -c');

  // 1. L'appli telle qu'elle sort de la boutique, sans reseau, puis avec : rien de neuf.
  await ouvrir(); note('sortie de la boutique, sans reseau : elle s’ouvre', (await vivante(40000)) ? 'oui' : await ecran(), !!(await vivante(1000)));
  await js("localStorage.setItem('lel-moi','1')"); // Pas compte dans l'audience.
  const integree = (await etat())?.integree; note('ses ecrans', await etat(), !!integree && (await etat()).version === integree && !(await etat()).prete);
  reseau(true); await jusqua(async () => (await enLigne()) !== null, 30000); await dors(4000);
  await ouvrir(); await dors(9000); note('avec le reseau, rien de neuf en ligne : rien ne change', await etat(), (await etat())?.version === integree && !(await etat()).prete && !!(await vivante())); photo('boutique');

  // 2. Un nouvel ecran est en ligne : pris en arriere-plan, montre a l'ouverture suivante.
  await demander('bon', BON);
  await ouvrir(); const pendant = (await etat())?.version; note('il arrive sans deranger', `${pendant} puis pret : ${await laisserChercher(BON)}`, pendant === integree && (await etat())?.prete === +BON);
  await ouvrir(); note('a l’ouverture suivante, les nouveaux ecrans', await etat(), (await etat())?.version === +BON);
  note('ils marchent', (await vivante()) ? 'oui' : await ecran(), !!(await vivante(1000))); await dors(3500); photo('nouveaux');
  note('erreurs de la page', erreurs, !erreurs.some((e) => /Content Security|Refused|ChunkLoad|404/i.test(e)));
  note('le carnet', carnet(), !!carnet() && JSON.stringify(carnet()).includes(BON));
  reseau(false); await ouvrir(); note('sans reseau aussi', `${(await etat())?.version} ${(await vivante()) ? 'vivante' : await ecran()}`, (await etat())?.version === +BON && !!(await vivante(1000))); reseau(true); await dors(6000);

  // 3. Un paquet casse, bien signe : page blanche. Les ecrans d'avant reviennent tout seuls.
  await demander('casse', CASSE);
  await ouvrir(); note('le paquet casse arrive', String(await laisserChercher(CASSE)), (await etat())?.prete === +CASSE);
  // Ouvert et refermé aussitôt, trois fois : la quatrième, les écrans d'avant sont là d'entrée.
  for (let i = 1; i <= 3; i++) { await ouvrir(); await dors(6000); const c = carnet(); note(`referme aussitot, ${i}`, { version: (await etat())?.version, carnet: c }, (await etat())?.version === +CASSE && c?.essais === i); }
  await ouvrir(); note('la quatrieme fois, les ecrans d’avant sont la d’entree', { etat: await etat(), carnet: carnet() }, (await etat())?.version === +BON && carnet()?.refusee === +CASSE && !!(await vivante())); photo('quatrieme');
  await ouvrir(); await dors(12000); note('le paquet casse n’est plus jamais repris', { etat: await etat(), carnet: carnet() }, (await etat())?.version === +BON && !(await etat()).prete && !!(await vivante()));

  // 4. Un nouveau venu tombe sur le paquet casse a sa toute premiere ouverture.
  const nouveauVenu = async () => { sh(`am force-stop ${PKG}`); sh(`pm clear ${PKG}`); sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`); reseau(false); await dors(1500); await ouvrir(); await vivante(40000); await js("localStorage.setItem('lel-moi','1');localStorage.removeItem('lel-ecrans-vus')"); await dors(1500); sh(`am force-stop ${PKG}`); reseau(true); await jusqua(async () => /Success|1 received/.test(sh('ping -c 1 -W 2 lisetlead.com')), 30000); await dors(2000); };
  await nouveauVenu(); const t1 = Date.now(); await ouvrir();
  const passe = await jusqua(async () => (await etat())?.version === +CASSE, 15000); note('nouveau venu, paquet casse', passe ? 'pris tout de suite' : `pas pris : ${JSON.stringify(await etat())}`);
  const sauve = await jusqua(async () => (await etat())?.version === integree && (await ecran()).includes(QUESTION), 60000);
  note('il retrouve une appli qui marche', `${JSON.stringify(await etat())} apres ${Math.round((Date.now() - t1) / 1000)} s`, !!sauve); photo('nouveau-venu-sauve');

  // 5. Le paquet repare : tout le monde le prend, et un nouveau venu le voit d'entree.
  await demander('encore', ENCORE);
  await ouvrir(); note('le paquet repare arrive', String(await laisserChercher(ENCORE)), (await etat())?.prete === +ENCORE);
  await ouvrir(); note('et il est la', `${(await etat())?.version} ${(await vivante()) ? 'vivante' : await ecran()}`, (await etat())?.version === +ENCORE && !!(await vivante(1000)));
  await nouveauVenu(); const t2 = Date.now(); await ouvrir(); const direct = await jusqua(async () => (await etat())?.version === +ENCORE && (await ecran()).includes(QUESTION), 30000);
  note('un nouveau venu voit les derniers ecrans d’entree', `${JSON.stringify(await etat())} apres ${Math.round((Date.now() - t2) / 1000)} s`, !!direct && Date.now() - t2 < 20000); photo('nouveau-venu');
  note('place prise sur le telephone', sh(`ls -la /data/data/${PKG}/ecrans`).replace(/\s+/g, ' ').trim());
} catch (e) { note('arret', String(e?.stack || e).slice(0, 600), false); photo('arret'); }
fs.writeFileSync(`${S}/logcat.txt`, sh('logcat -d -v time').split('\n').filter((l) => /screens|ecrans|RustStdout|FATAL|chromium/i.test(l)).slice(-1500).join('\n'));
fs.writeFileSync(`${S}/resume.txt`, R.join('\n'));
console.log(`\n${rates ? `${rates} NON` : 'TOUT OUI'}`);
process.exit(rates ? 1 : 0);
