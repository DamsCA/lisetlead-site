// La vraie appli Android, celle de la boutique, avec un livre et un vrai doigt : d'abord avec les écrans livrés dans
// la boutique, puis avec ceux qu'elle prend en ligne. Une photo avant, une pendant que le doigt tient la page, une après.
// Rien n'est compté dans l'audience. Livre d'essai : Alice, domaine public.
import http from 'node:http'; import fs from 'node:fs'; import { spawn, spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`, LIVRE = process.argv[2], S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const t0 = Date.now(), dors = (ms) => new Promise((r) => setTimeout(r, ms)); let rates = 0;
const note = (nom, vu, bon) => { if (bon === false) rates++; console.log(`${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s ${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); };
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); }, sh = (c) => adb('shell', c);
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28, timeout: 60000 }); fs.writeFileSync(`${S}/${n}.png`, r.stdout); };
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(5000, () => q.destroy(new Error('muet'))); });
let ws, n = 1; const att = new Map(); const limite = (p, ms = 8000) => Promise.race([p, dors(ms).then(() => { throw new Error('muet'); })]);
const envoie = (method, params = {}) => new Promise((ok) => { const id = n++; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
const AVANT = `try{localStorage.setItem('lel-moi','1');localStorage.setItem('lel-tutoriel-vu:visiteur','1');sessionStorage.setItem('lel-invitation-fermee','1')}catch{}(()=>{const b=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(u,d)=>/stats.evenement|defi/.test(String(u))?true:b(u,d);const f=window.fetch;window.fetch=(u,o)=>/stats.evenement|defi.(minute|livre)/.test(String(u&&u.url||u))?Promise.resolve(new Response('{}')):f(u,o)})()`;
async function connecter() {
  for (let i = 0; i < 120; i++) { const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0];
    if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) { adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try { const p = (await json('/json/list')).find((x) => x.type === 'page' && /tauri/.test(x.url)); if (p) { ws = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${p.id}`); await limite(new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('ws')); })); ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } };
        await limite(envoie('Runtime.enable')); await limite(envoie('Page.enable')); await limite(envoie('Network.enable')); await limite(envoie('Network.setBlockedURLs', { urls: ['*api/stats/*', '*api/defi/minute*', '*api/defi/livre*'] })); await limite(envoie('Page.addScriptToEvaluateOnNewDocument', { source: AVANT })); return p.url; } } catch {} }
    await dors(1000); }
  throw new Error('pas de page');
}
const js = (e, d = 20000) => Promise.race([envoie('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }).then((m) => m.result?.exceptionDetails ? 'EXC ' + (m.result.exceptionDetails.exception?.description || '').slice(0, 300) : m.result?.result?.value), dors(d).then(() => 'DELAI')]);
const jusqua = async (f, ms = 20000) => { const t = Date.now(); for (;;) { let v; try { v = await f(); } catch {} if (v && v !== 'DELAI' && !String(v).startsWith('EXC')) return v; if (Date.now() - t > ms) return null; await dors(700); } };
const ecran = () => js('document.body.innerText').then((t) => String(t || '').replace(/\s+/g, ' ').trim()), chemin = () => js('location.pathname'), etat = () => js("window.__TAURI_INTERNALS__.invoke('ecrans_etat')");
const toucher = async (t, ms = 6000) => { const c = await jusqua(() => js(`(()=>{const t=${JSON.stringify(t)};const b=[...document.querySelectorAll('button,a,[role=button]')].filter(b=>b.offsetParent).find(b=>b.innerText.replace(/\\s+/g,' ').includes(t)||(b.getAttribute('aria-label')||'').includes(t));if(!b)return null;const r=b.getBoundingClientRect();return [Math.round((r.x+r.width/2)*devicePixelRatio),Math.round((r.y+r.height/2)*devicePixelRatio)]})()`), ms); if (!Array.isArray(c)) return false; sh(`input tap ${c[0]} ${c[1]}`); await dors(1500); return true; };
const reseau = (oui) => { sh(`svc wifi ${oui ? 'enable' : 'disable'}`); sh(`svc data ${oui ? 'enable' : 'disable'}`); };
const ouvrir = async () => { sh(`am force-stop ${PKG}`); await dors(1500); sh(`am start -n ${ACT}`); const u = await connecter(); await dors(4000); return u; };
const [W, H] = (sh('wm size').match(/(\d+)x(\d+)/) || [0, 1080, 2400]).slice(1).map(Number), Y = Math.round(H * 0.5), D = Math.round(W * 0.86), G = Math.round(W * 0.14);
const pos = () => js("(()=>{const r=document.querySelector('foliate-view').renderer;return [r.getContents()[0]?.index,r.page]})()");
const trace = () => js("(()=>{const h=document.documentElement;return [h.classList.contains('lel-turning'),[...document.querySelectorAll('canvas')].filter(c=>c.offsetWidth>200).length,[...document.querySelectorAll('*')].filter(e=>e.style?.viewTransitionName).length]})()");
let id;
const ouvrirLivre = async (ms = 60000) => { const r = sh(`am start -n ${ACT} -a android.intent.action.VIEW -d content://media/external/file/${id} -t application/epub+zip --grant-read-uri-permission`).replace(/\s+/g, ' ').trim(); if (/Exception|Error/.test(r)) note('envoi du livre', r.slice(0, 300), false); const ok = await jusqua(async () => (await js("document.querySelector('foliate-view')?.renderer?.getContents?.()?.length>0")) === true, ms); await dors(3000); return ok; };
const parFichier = async (nom) => { for (const attente of [0, 15000]) { await ouvrir(); await dors(attente); const t = Date.now(); const ok = await ouvrirLivre(30000); note(`${nom}, fichier ouvert ${attente / 1000} s après le démarrage`, `${ok ? 'ouvert' : 'RIEN'} en ${Math.round((Date.now() - t) / 1000)} s, ${await chemin()}`); photo(`${nom}-fichier-${attente / 1000}`); } };
const tourner = async (nom, pages) => {
  await js("(async()=>{const v=document.querySelector('foliate-view');const s=v.book.sections.map((x,i)=>[x.size,i]).sort((a,b)=>b[0]-a[0])[0][1];await v.goTo(s);await v.next();await v.next()})()"); await dors(2500);
  for (let i = 1; i <= pages; i++) { const a = await pos(); photo(`${nom}-${i}-a-avant`); const g = spawn('adb', ['shell', `input swipe ${D} ${Y} ${G} ${Y} 4000`], { stdio: 'ignore' }); const fini = new Promise((r) => g.on('exit', r)); await dors(1700); const pendant = await trace(); photo(`${nom}-${i}-b-tenu`); await fini; await dors(2500); photo(`${nom}-${i}-c-apres`); note(`${nom}, page ${i}`, `${JSON.stringify(a)} → ${JSON.stringify(await pos())} | pendant ${JSON.stringify(pendant)} | après ${JSON.stringify(await trace())}`); }
  const a = await pos(); const g = spawn('adb', ['shell', `input swipe ${G} ${Y} ${D} ${Y} 4000`], { stdio: 'ignore' }); const fini = new Promise((r) => g.on('exit', r)); await dors(1700); photo(`${nom}-retour-b-tenu`); await fini; await dors(2500); photo(`${nom}-retour-c-apres`); note(`${nom}, en arrière`, `${JSON.stringify(a)} → ${JSON.stringify(await pos())}`);
};
try {
  note('téléphone', `Android ${sh('getprop ro.build.version.release').trim()} | ${sh("dumpsys webviewupdate | grep -m1 'Current WebView package'").trim()} | ${sh('getprop ro.product.cpu.abilist').trim()} | ${W}x${H}`);
  sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`); sh('settings put secure immersive_mode_confirmations confirmed'); reseau(false); await dors(3000);
  adb('push', LIVRE, '/sdcard/Download/alice.epub'); sh('content call --uri content://media --method scan_volume --arg external_primary'); await dors(3000);
  id = (sh(`content query --uri content://media/external/file --projection _id:_display_name --where "_display_name='alice.epub'"`).match(/_id=(\d+)/) || [])[1]; note('le livre est sur le téléphone', id || 'introuvable', !!id);
  await ouvrir(); await js('void(location.reload())'); await dors(5000); const avant = await etat(); note('appli de la boutique, sans réseau', avant, !!avant?.integree); note('navigateur', await js("navigator.userAgent.match(/Chrome\\/[\\d.]+/)?.[0]+' | effet livre possible : '+CSS.supports('view-transition-group','nearest')"));
  note('écran', (await ecran()).slice(0, 140)); await toucher('J’ai déjà mes livres', 15000); await dors(3000); await toucher('Passer', 3000); photo('0-depart');
  note('le livre s’ouvre', String(await ouvrirLivre()), (await chemin()) === '/reader'); await tourner('boutique', 6); await parFichier('boutique');
  reseau(true); note('réseau revenu', String(!!(await jusqua(async () => /VALIDATED/.test(sh('dumpsys connectivity | grep NetworkAgentInfo')), 90000)))); const VERSION = (await (await fetch(`https://lisetlead.com/ecrans/1/android.json?${Date.now()}`)).json()).version; note('écrans en ligne', String(VERSION));
  await ouvrir(); note('première ouverture : ils arrivent', String(await jusqua(async () => (await etat())?.prete === VERSION, 120000)));
  await ouvrir(); const apres = await etat(); note('deuxième ouverture : ils sont là', apres, apres?.version === VERSION);
  await dors(6000); await toucher('Lire', 20000); const lu = await jusqua(async () => (await js("document.querySelector('foliate-view')?.renderer?.getContents?.()?.length>0")) === true, 60000); note('« Lire » ouvre le livre', String(lu), !!lu && (await chemin()) === '/reader'); await dors(3000); await tourner('corrige', 6);
  for (const [nom, x1, x2] of [['six glissés vers la suite', D, Math.round(W * 0.4)], ['six glissés en arrière', G, Math.round(W * 0.6)]]) { const a = await pos(); sh(Array.from({ length: 6 }, () => `input swipe ${x1} ${Y} ${x2} ${Y} 90`).join('; ')); const t = Date.now(); const propre = await jusqua(async () => { const e = await trace(); return Array.isArray(e) && !e[0] && !e[2]; }, 25000); note(nom, `${JSON.stringify(a)} → ${JSON.stringify(await pos())} | tout est rangé après ${Date.now() - t} ms`, !!propre); }
  photo('9-fin');
  await parFichier('corrige');
} catch (e) { note('ARRÊT', String(e.stack || e).slice(0, 500), false); photo('arret'); }
fs.writeFileSync(`${S}/logcat.txt`, adb('logcat', '-d', '-v', 'time').slice(-600000)); console.log(rates ? `${rates} NON` : 'TOUT OUI'); process.exit(rates ? 1 : 0);
