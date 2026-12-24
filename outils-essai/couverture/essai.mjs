// « Écouter » demandé sur la couverture d'un livre : l'appli telle qu'elle sort de la boutique, puis
// la même avec les écrans pris en direct sur lisetlead.com/ecrans/. Rien n'est compté dans l'audience.
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`;
const VERSION = +process.env.VERSION;
const S = 'sortie'; fs.mkdirSync(S, { recursive: true });
const adb = (...a) => { const r = spawnSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 60000 }); return (r.stdout || '') + (r.stderr || ''); };
const sh = (c) => adb('shell', c);
const dors = (ms) => new Promise((r) => setTimeout(r, ms));
let np = 0;
const photo = (n) => { const r = spawnSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }); fs.writeFileSync(`${S}/${String(++np).padStart(2, '0')}-${n}.png`, r.stdout); };
const R = []; let rates = 0;
const note = (nom, vu, bon) => { if (bon === false) rates++; const l = `${bon === undefined ? '   ' : bon ? 'OK ' : 'NON'} ${nom} : ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`; R.push(l); console.log(l); };
const json = (path) => new Promise((ok, ko) => { const q = http.get({ host: '127.0.0.1', port: 9333, path, headers: { Host: 'localhost' } }, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => { try { ok(JSON.parse(d)); } catch (e) { ko(e); } }); }); q.on('error', ko); q.setTimeout(5000, () => q.destroy(new Error('muet'))); });
let ws, n = 1; const att = new Map();
const envoie = (method, params = {}) => new Promise((ok) => { const id = n++; att.set(id, ok); ws.send(JSON.stringify({ id, method, params })); });
// Ce que la page dit dans sa console, avec l'heure.
const consoles = [];
const entendre = (m) => {
  const h = new Date().toISOString().slice(11, 19);
  if (m.method === 'Runtime.consoleAPICalled') consoles.push(`${h} ${m.params.type} ${m.params.args.map((a) => a.value !== undefined ? String(a.value) : a.description || (a.preview ? JSON.stringify(a.preview.properties?.map((x) => `${x.name}:${x.value}`)) : a.type)).join(' ').slice(0, 600)}`);
  else if (m.method === 'Network.requestWillBeSent' && /ipc\.localhost.*listener/i.test(m.params.request.url)) consoles.push(`${h} IPC ${decodeURIComponent(m.params.request.url.split('ipc.localhost/')[1])} ${m.params.request.postData || ''} (${m.params.requestId})`);
  else if (m.method === 'Network.responseReceived' && /ipc\.localhost.*listener/i.test(m.params.response.url)) consoles.push(`${h} IPC reponse ${m.params.response.status} (${m.params.requestId})`);
  else if (m.method === 'Runtime.exceptionThrown') consoles.push(`${h} EXCEPTION ${(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text || '').slice(0, 600)}`);
};
const SANS_AUDIENCE = "(()=>{const b=navigator.sendBeacon.bind(navigator);navigator.sendBeacon=(u,d)=>String(u).includes('stats/evenement')?true:b(u,d);const f=window.fetch;window.fetch=(u,o)=>String(u&&u.url||u).includes('stats/evenement')?Promise.resolve(new Response('{}')):f(u,o)})()";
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
          ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } else entendre(m); };
          await envoie('Runtime.enable'); await envoie('Page.enable'); await envoie('Network.enable'); await envoie('Network.setBlockedURLs', { urls: ['*api/stats/evenement*'] });
          await envoie('Page.addScriptToEvaluateOnNewDocument', { source: SANS_AUDIENCE });
          return p.url;
        }
      } catch {}
    }
    await dors(1000);
  }
  throw new Error('pas de page');
}
const js = (e, d = 15000) => Promise.race([envoie('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }).then((m) => m.result?.exceptionDetails ? 'EXC ' + (m.result.exceptionDetails.exception?.description || '').slice(0, 300) : m.result?.result?.value), dors(d).then(() => 'DELAI')]);
const jusqua = async (f, ms = 20000) => { const t = Date.now(); for (;;) { const v = await f(); if (v && v !== 'DELAI') return v; if (Date.now() - t > ms) return null; await dors(700); } };
const ecran = () => js('document.body.innerText').then((t) => String(t || '').replace(/\s+/g, ' ').trim());
const voir = (t, ms) => jusqua(async () => (await ecran()).includes(t), ms);
// Un vrai doigt : l'endroit du bouton dans la page, puis un appui du telephone.
const toucher = async (t) => {
  const c = await jusqua(() => js(`(()=>{const t=${JSON.stringify(t)};const b=[...document.querySelectorAll('button,a,[role=button]')].filter(b=>b.offsetParent).find(b=>b.innerText.replace(/\\s+/g,' ').includes(t)||(b.getAttribute('aria-label')||'').includes(t));if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect();return [Math.round((r.x+r.width/2)*devicePixelRatio),Math.round((r.y+r.height/2)*devicePixelRatio)]})()`), 12000);
  if (!c || !Array.isArray(c)) { note(`bouton « ${t} »`, await ecran(), false); return false; }
  sh(`input tap ${c[0]} ${c[1]}`); await dors(1200); return true;
};
const chemin = () => js('location.pathname');
const etat = () => js("window.__TAURI_INTERNALS__.invoke('ecrans_etat')");
const reseau = (oui) => { sh(`svc wifi ${oui ? 'enable' : 'disable'}`); sh(`svc data ${oui ? 'enable' : 'disable'}`); };
const page = async () => ((await ecran()).match(/\d+ \/ \d+/) || ['aucun'])[0];
const ouvrir = async () => { sh(`am force-stop ${PKG}`); await dors(1500); sh(`am start -n ${ACT}`); await connecter(); await dors(5000); };
const gms = () => sh('pidof com.google.android.gms.persistent').trim() + '/' + sh('pidof com.google.android.gms').trim();
const calme = async () => { for (let vu = '', t = Date.now(), t0 = t; Date.now() - t < 25000 && Date.now() - t0 < 120000; await dors(3000)) { const p = gms(); if (p !== vu) { vu = p; t = Date.now(); } } };
/** Fermee par le telephone ? La raison qu'il donne, et on rouvre. */
const vivante = async (ou) => {
  if (sh(`pidof ${PKG}`).trim()) return true;
  const l = sh('logcat -d -v time').split('\n').filter((x) => /lisetlead/.test(x) && /Killing|died|dying|Fatal|crash|ANR/i.test(x)).slice(-4).map((x) => x.trim().slice(0, 260));
  note(`l'appli a ete fermee (${ou})`, l); return false;
};
const ids = {};
const deposer = async () => {
  for (const x of ['a', 'b']) adb('push', `essai-${x}.epub`, `/sdcard/Download/essai-${x}.epub`);
  sh('content call --uri content://media --method scan_volume --arg external_primary'); await dors(3000);
  for (const x of ['a', 'b']) ids[x] = (sh(`content query --uri content://media/external/file --projection _id:_display_name --where "_display_name='essai-${x}.epub'"`).match(/_id=(\d+)/) || [])[1];
  note('fichiers', ids, !!ids.a && !!ids.b);
};
const ouvrirLivre = async (x) => {
  sh(`am start -n ${ACT} -a android.intent.action.VIEW -d content://media/external/file/${ids[x]} -t application/epub+zip --grant-read-uri-permission`);
  const ok = await jusqua(async () => /reader/.test(await chemin()), 25000); await dors(6000); note(`livre ${x} ouvert`, `${await chemin()} page ${await page()}`, !!ok);
  if (await js("[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim()==='Passer')")) { await toucher('Passer'); await dors(1500); }
};
/** Appuie sur « Écouter » : ce que l'appli répond, et les phrases dites ensuite. */
const ecouter = async (nom) => {
  // La barre du bas reste dans la page quand elle est cachée : le bouton doit être vraiment sous le doigt.
  const ou = `(()=>{for(const b of document.querySelectorAll('button,[role=button]')){if(!/^Écouter$/.test(b.innerText.trim())&&!/^Écouter$/.test(b.getAttribute('aria-label')||''))continue;const r=b.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const e=document.elementFromPoint(x,y);if(e&&b.contains(e))return [Math.round(x*devicePixelRatio),Math.round(y*devicePixelRatio)]}return null})()`;
  let c = await js(ou);
  for (let i = 0; i < 5 && !Array.isArray(c); i++) { sh('input tap 360 780'); await dors(2000); c = await js(ou); }
  photo(`${nom}-avant`); if (!Array.isArray(c)) { note(`${nom} : bouton « Écouter »`, 'introuvable', false); return { message: null, dites: 0 }; }
  const debut = consoles.length; sh(`input tap ${c[0]} ${c[1]}`);
  const message = await jusqua(() => js("[...document.querySelectorAll('.toast,[role=alert],.alert')].map(x=>x.innerText.trim()).filter(Boolean).join(' / ')||null"), 6000);
  photo(`${nom}-juste-apres`); await dors(24000); photo(`${nom}-apres`);
  const dites = consoles.slice(debut).filter((l) => /\[TTS\] speak/.test(l)).length;
  return { message, dites, console: consoles.slice(debut).filter((l) => /TTS|voice|voix|iterable/i.test(l)).map((l) => l.slice(0, 160)).slice(0, 12) };
};

try {
  sh('wm size 720x1560'); sh('wm density 280'); sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`); reseau(false);
  await calme();
  sh('logcat -G 8M'); sh('logcat -c'); await deposer();
  note('voix du telephone', sh('settings get secure tts_default_synth').trim() + ' ' + sh('pm list packages | grep -i tts').trim());

  // 1. La version des boutiques, sans reseau : le defaut.
  await ouvrir(); await js("localStorage.setItem('lel-moi','1')"); const integree = (await etat())?.integree; note('sortie de la boutique', await etat(), !!integree);
  await toucher('J’ai déjà mes livres'); await dors(4000);
  if (await js("[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim()==='Passer')")) { await toucher('Passer'); await dors(1500); }
  await ouvrirLivre('a'); const avant = await ecouter('boutique'); note('boutique, couverture, « Écouter »', avant); note('  le defaut se voit', String(avant.message), avant.dites === 0 && /not iterable/.test(String(avant.console)));
  await ouvrir(); await ouvrirLivre('a'); note('boutique, livre rouvert sur sa couverture : numero de page', await page());

  // 2. Avec le reseau, les ecrans corriges arrivent, et sont la a l'ouverture suivante.
  reseau(true); await calme(); await ouvrir(); note('les ecrans corriges arrivent', String(await jusqua(async () => (await etat())?.prete === VERSION, 60000)));
  await ouvrir(); note('ils sont la', await etat(), (await etat())?.version === VERSION);
  await ouvrirLivre('a'); if (!(await vivante('livre rouvert'))) { await ouvrir(); await ouvrirLivre('a'); } const p = await page(); note('rouvert sur sa couverture : le numero de page', p, /^1 \//.test(p));
  const apres = await ecouter('corrige-rouvert'); note('corrige, livre rouvert, « Écouter »', apres, !/indisponible/.test(apres.message || '') && apres.dites >= 2);
  await ouvrir(); await ouvrirLivre('b'); const neuf = await ecouter('corrige-neuf'); note('corrige, livre jamais ouvert, « Écouter »', neuf, !/indisponible/.test(neuf.message || '') && neuf.dites >= 2);
  note('page apres la lecture', await page());
} catch (e) { note('ARRET', String(e.stack || e).slice(0, 600), false); photo('arret'); }
fs.writeFileSync(`${S}/console.txt`, consoles.join('\n')); await vivante('a la fin'); fs.writeFileSync(`${S}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
fs.writeFileSync(`${S}/resume.txt`, R.join('\n')); console.log(`\n${rates ? `${rates} NON` : 'TOUT OUI'}`); process.exit(rates ? 1 : 0);
