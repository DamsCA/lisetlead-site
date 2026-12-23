// Essai : l'heure et la batterie ne couvrent plus le haut des pages (BandeHaut).
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`;
const PARTIE = process.env.PARTIE || 'plat';
const S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c);
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${PARTIE}-${n}.png`, r.stdout); };
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(5000, () => q.destroy(new Error('delai'))); });
const R = { partie: PARTIE, pages: {} };
let ws, n = 1; const att = new Map();
async function connecter() {
  for (let i = 0; i < 60; i++) {
    const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0];
    if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try {
        const p = (await json('/json/list')).find((x) => x.type === 'page' && /tauri/.test(x.url));
        if (p) {
          ws = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${p.id}`);
          await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('ws')); });
          ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } };
          for (const [method, params] of [['Page.enable', {}], ['Network.enable', {}], ['Network.setBlockedURLs', { urls: ['*api/stats/evenement*'] }],
            ['Page.addScriptToEvaluateOnNewDocument', { source: "(()=>{const b=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(u,d)=>String(u).includes('stats/evenement')?true:b(u,d);const f=window.fetch;window.fetch=(u,o)=>String(u&&u.url||u).includes('stats/evenement')?Promise.resolve(new Response('{}')):f(u,o)})()" }]])
            ws.send(JSON.stringify({ id: n++, method, params }));
          return;
        }
      } catch {}
    }
    await dors(1000);
  }
  throw new Error('pas de page');
}
const js = (e, d = 15000) => Promise.race([new Promise((ok) => { const id = n++; att.set(id, (m) => ok(m.result?.exceptionDetails ? 'EXC ' + (m.result.exceptionDetails.exception?.description || '').slice(0, 300) : m.result?.result?.value)); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, awaitPromise: true, returnByValue: true } })); }), dors(d).then(() => 'DELAI')]);
const MESURE = `(async()=>{const m=document.querySelector('main');const b=m&&m.firstElementChild;const r=b&&b.getBoundingClientRect();const s=b&&b.nextElementSibling;const h=await __TAURI_INTERNALS__.invoke('plugin:native-bridge|get_status_bar_height').catch(e=>String(e));const i=await __TAURI_INTERNALS__.invoke('plugin:native-bridge|get_safe_area_insets').catch(e=>String(e));const px=devicePixelRatio;return {adresse:location.pathname,bande:b&&b.getAttribute('aria-hidden')==='true'&&b.className.includes('sticky')?{haut:r.top,hauteur:+r.height.toFixed(1),couleur:getComputedStyle(b).backgroundColor}:null,suite:s?+s.getBoundingClientRect().top.toFixed(1):null,defile:m?m.scrollTop:null,barre_etat:h&&h.height?+(h.height/px).toFixed(1):h,encoche:i&&i.top,devant:document.elementFromPoint(innerWidth/2,4)===b}})()`;
const barre = () => (sh('dumpsys window').match(/LIGHT_STATUS_BARS/g) || []).length ? 'caracteres sombres' : 'caracteres clairs';

try {
  if (PARTIE === 'encoche') { R.encoche = sh('cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation.tall').trim(); await dors(4000); }
  sh('svc wifi disable'); sh('svc data disable'); sh('svc power stayon true'); await dors(1500);
  sh(`am start -W -n ${ACT}`); await connecter(); await dors(2000);
  sh('svc wifi enable'); sh('svc data enable'); await dors(6000);
  await js("void(location.href='/library')"); await dors(9000); await connecter().catch(() => {});
  R.bibliotheque_avant = await js('location.pathname'); photo('0-library');
  for (const page of ['defi', 'defi/reglement', 'bibliotheque', 'bibliotheque/le-fonceur', 'decouvrir', 'cgu']) {
    const f = page.replaceAll('/', '-'); const r = (R.pages[page] = {});
    await js(`void(location.href='/${page}')`); await dors(5000); await connecter().catch(() => {}); await dors(1500);
    r.haut = await js(MESURE); r.barre = barre(); photo(`${f}-1`);
    await js("document.querySelector('main').scrollTop=700"); await dors(700);
    r.defile = await js(MESURE); photo(`${f}-2`);
  }
  // Retour a la bibliotheque de l'appli : elle remet sa propre barre d'etat.
  await js("void(location.href='/library')"); await dors(8000); await connecter().catch(() => {});
  R.retour = { adresse: await js('location.pathname'), barre: barre() }; photo('9-library');
} catch (e) { R.arret = String(e.stack || e); photo('arret'); }
R.vivante = !!sh(`pidof ${PKG}`).trim();
fs.writeFileSync(`${S}/${PARTIE}.json`, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R, null, 1));
fs.writeFileSync(`${S}/logcat.txt`, adb('logcat', '-d', '-v', 'brief'));
const bon = !R.arret && Object.values(R.pages).every((p) => p.haut?.bande && p.haut.bande.hauteur >= p.haut.barre_etat - 0.6 && p.haut.suite >= p.haut.bande.hauteur - 0.6 && p.defile?.bande?.haut === 0 && p.defile.devant);
console.log(bon ? 'BON' : 'A REGARDER'); process.exit(bon ? 0 : 1);
