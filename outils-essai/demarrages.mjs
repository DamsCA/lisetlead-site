// Combien de demarrages restent figes ? Meme suite que essai.mjs : ouverture
// hors ligne, reseau, page rechargee, et a chaque etape la page doit repondre.
// Un blocage laisse la pile de tous les fils (debuggerd, /data/anr).
// MODE=collision : la page demande sans arret un dossier au telephone (une
// commande qui attend le fil principal) pendant que la page se recharge.
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`;
const S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c);
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(4000, () => q.destroy(new Error('delai'))); });
let ws, n = 1; const att = new Map();
const MUET = "(()=>{const b=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(u,d)=>String(u).includes('stats/evenement')?true:b(u,d);const f=window.fetch;window.fetch=(u,o)=>String(u&&u.url||u).includes('stats/evenement')?Promise.resolve(new Response('{}')):f(u,o)})()";
const COLLISION = "(()=>{const f=async()=>{for(;;){try{await window.__TAURI_INTERNALS__.invoke('plugin:path|resolve_directory',{directory:14});window.__c=(window.__c||0)+1}catch{await new Promise(r=>setTimeout(r,20))}}};for(let i=0;i<4;i++)f()})()";
async function connecter() {
  for (let i = 0; i < 25; i++) {
    const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0];
    if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try {
        const p = (await json('/json/list')).find((x) => x.type === 'page' && /tauri/.test(x.url));
        if (p) {
          ws = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${p.id}`);
          await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('ws')); setTimeout(() => ko(new Error('ws')), 5000); });
          ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } };
          for (const [method, params] of [['Page.enable', {}], ['Network.enable', {}], ['Network.setBlockedURLs', { urls: ['*api/stats/evenement*'] }], ['Page.addScriptToEvaluateOnNewDocument', { source: MUET + (process.env.MODE === 'collision' ? ';' + COLLISION : '') }]]) ws.send(JSON.stringify({ id: n++, method, params }));
          return true;
        }
      } catch {}
    }
    await dors(1000);
  }
  return false;
}
const js = (e, d) => Promise.race([new Promise((ok) => { const id = n++; att.set(id, (m) => ok(m.result?.result?.value ?? 'vide')); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); }), dors(d).then(() => null)]);
// La page repond, et le telephone derriere elle aussi.
const vit = async () => (await js("Promise.resolve(window.__TAURI_INTERNALS__.invoke('plugin:native-bridge|get_status_bar_height',{payload:{}})).then(()=>'ok',()=>'ok')", 15000)) !== null;

const bilan = { version: process.env.VERSION, essais: 0, figes: [] };
adb('root'); await dors(3000); adb('wait-for-device'); sh('svc power stayon true'); sh('svc wifi disable'); sh('svc data disable');
// Les services Google Play de l'emulateur redemarrent peu apres l'allumage et
// emportent l'appli : on attend qu'ils soient stables 90 secondes.
for (let vu = '', t = Date.now(), t0 = t; Date.now() - t < 90000 && Date.now() - t0 < 300000; await dors(3000)) { const p = sh('pidof com.google.android.gms.persistent').trim(); if (p !== vu) { vu = p; t = Date.now(); } } sh('logcat -G 8M');
const FIN = Date.now() + Number(process.env.MINUTES || 12) * 60000;
while (Date.now() < FIN) {
  bilan.essais++; const i = bilan.essais; let etape = 'ouverture';
  sh(`am force-stop ${PKG}`); sh('svc wifi disable'); sh('svc data disable'); sh('logcat -c'); await dors(1200);
  sh(`am start -W -n ${ACT}`);
  let bon = await connecter();
  if (bon) { etape = 'apres ouverture'; await dors(1500); bon = await vit(); }
  if (bon && process.env.MODE === 'collision') { for (let k = 1; bon && k <= 25; k++) { etape = `collision ${k}`; await js('void(location.reload())', 5000); await dors(1800); bon = await vit(); if (bon) { bilan.pages = (bilan.pages || 0) + 1; bilan.commandes = (bilan.commandes || 0) + ((await js('window.__c||0', 5000)) || 0); } } }
  else if (bon) { etape = 'apres reseau'; sh('svc wifi enable'); sh('svc data enable'); await dors(4000); bon = await vit(); }
  for (let k = 1; bon && process.env.MODE !== 'collision' && k <= 3; k++) { etape = `page rechargee ${k}`; await js('void(location.reload())', 5000); await dors(3500); bon = await vit(); }
  if (!bon) {
    const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0]; bilan.figes.push({ i, etape, pid: pid || 'appli tuee' }); console.log('FIGE', i, etape);
    if (bilan.figes.length <= 4) {
      const f = `${S}/fige-${i}`;
      fs.writeFileSync(`${f}-natif.txt`, sh(`debuggerd -b ${pid}`));
      sh(`kill -3 ${pid}`); await dors(4000);
      fs.writeFileSync(`${f}-java.txt`, sh('cat $(ls -t /data/anr/* | head -1)'));
      fs.writeFileSync(`${f}-journal.txt`, adb('logcat', '-d'));
    }
  }
  try { ws?.close(); } catch {} att.clear();
}
sh('svc wifi disable');
fs.writeFileSync(`${S}/bilan.json`, JSON.stringify(bilan, null, 1)); console.log(JSON.stringify(bilan));
process.exit(0);
