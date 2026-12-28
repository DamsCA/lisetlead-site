// La bibliothèque vide : l'appli telle qu'elle sort de la boutique, puis la même avec les écrans pris en
// direct sur lisetlead.com/ecrans/. Rien n'est compté dans l'audience.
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
// L'appli peut se relancer pendant qu'on lui parle : sans limite, on attendrait pour toujours.
const limite = (p, ms = 8000) => Promise.race([p, dors(ms).then(() => { throw new Error('muet'); })]);
async function connecter() {
  for (let i = 0; i < 60; i++) {
    const pid = sh(`pidof ${PKG}`).trim().split(/\s+/)[0];
    if (pid && sh('cat /proc/net/unix').includes(`webview_devtools_remote_${pid}`)) {
      adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
      try {
        const p = (await json('/json/list')).find((x) => x.type === 'page' && /tauri/.test(x.url));
        if (p) {
          ws = new WebSocket(`ws://127.0.0.1:9333/devtools/page/${p.id}`);
          await limite(new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(new Error('ws')); }));
          ws.onmessage = (e) => { const m = JSON.parse(e.data); if (att.has(m.id)) { att.get(m.id)(m); att.delete(m.id); } else entendre(m); };
          await limite(envoie('Runtime.enable')); await limite(envoie('Page.enable')); await limite(envoie('Network.enable')); await limite(envoie('Network.setBlockedURLs', { urls: ['*api/stats/evenement*'] }));
          await limite(envoie('Page.addScriptToEvaluateOnNewDocument', { source: SANS_AUDIENCE }));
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
/** Où sont la carte, le bouton et le lien, par rapport au titre et à la barre du bas. */
const mesure = () => js(`(()=>{const r=(e)=>{if(!e)return null;const b=e.getBoundingClientRect();return [Math.round(b.top),Math.round(b.bottom)]};const t=(x)=>[...document.querySelectorAll('button')].find((e)=>x.test(e.textContent)&&e.offsetParent);
const titre=r(document.querySelector('[role=banner]')),carte=r(t(/^Un livre en/)),bouton=r(t(/^Importer/)),lien=r(t(/^Connectez/)),barre=r([...document.querySelectorAll('nav')].find((e)=>e.offsetParent||e.getBoundingClientRect().height));
return {ecran:[innerWidth,innerHeight],titre,carte,bouton,lien,barre,espace:titre&&carte?carte[0]-titre[1]:null}})()`);
const bon = (m) => !!m?.bouton && m.espace !== null && m.espace < 30 && m.bouton[1] <= m.barre[0] && (!m.lien || m.lien[1] <= m.barre[0]);
const passer = async () => { if (await js("[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim()==='Passer')")) { await toucher('Passer'); await dors(1500); } };

try {
  sh('wm size 720x1560'); sh('wm density 280'); sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`); reseau(false);
  await calme(); sh('logcat -G 8M'); sh('logcat -c');

  // 1. La version des boutiques, sans réseau.
  await ouvrir(); await js("localStorage.setItem('lel-moi','1')"); note('sortie de la boutique', await etat(), !!(await etat())?.integree);
  await toucher('J’ai déjà mes livres'); await dors(4000); await passer();
  photo('boutique'); note('boutique, bibliothèque vide', await mesure());

  // 2. Avec le réseau, les écrans corrigés arrivent, et sont là à l'ouverture suivante.
  // L'appli ne cherche la mise à jour que quatre secondes après son ouverture : attendre d'abord que le réseau soit revenu.
  reseau(true); note('réseau revenu', String(!!(await jusqua(async () => /VALIDATED/.test(sh('dumpsys connectivity | grep NetworkAgentInfo')), 90000)))); await calme();
  await ouvrir(); note('les écrans corrigés arrivent', String(await jusqua(async () => (await etat())?.prete === VERSION, 60000)));
  await ouvrir(); note('ils sont là', await etat(), (await etat())?.version === VERSION); await passer();
  const m = await jusqua(async () => { const x = await mesure(); return x?.bouton ? x : null; }, 20000); await dors(1500);
  photo('corrige'); note('corrigé, bibliothèque vide', m, bon(m));

  // 2 bis. Le classement refait (28/12), dans la vraie appli. Pas de photo : ce sont de vrais lecteurs.
  await js("location.assign('/defi')");
  const d = await jusqua(async () => { const v = await js(`(()=>{const m=document.querySelector('main'),t=document.body?.innerText||'';if(!m||!/Temps lu/.test(t))return null;const coupes=[...m.querySelectorAll('*')].filter(e=>e.childElementCount===0&&!e.closest('.sr-only')&&e.textContent.trim()&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow==='hidden').length;return {page:location.pathname,chiffres:['Série','Jours lus','Temps lu'].filter(x=>t.includes(x)).length,nomsCoupes:coupes,vide:document.scrollingElement.scrollHeight-innerHeight}})()`); return v && typeof v === 'object' ? v : null; }, 40000);
  note('le classement refait', d || (await ecran()).slice(0, 160), !!d && d.chiffres === 3 && d.nomsCoupes === 0 && d.vide <= 2);
  await ouvrir(); await passer(); await dors(2000);

  // 3. Le bouton répond, puis la même page sans réseau, sur un petit écran.
  await toucher('Importer des livres'); await dors(4000); photo('importer');
  note('« Importer des livres » ouvre', (sh('dumpsys activity activities').match(/(?:mResumedActivity|topResumedActivity|ResumedActivity)[^\n]*/) || ['?'])[0].trim().slice(0, 160));
  sh('input keyevent 4'); await dors(1500);
  reseau(false); sh('wm size 720x1280'); sh('wm density 320'); await ouvrir(); await passer(); await dors(1500);
  photo('petit-ecran'); note('petit écran, sans réseau', await mesure());
  await js("document.querySelector('.hero.drop-zone').scrollTop=9999"); await dors(800); photo('petit-ecran-en-bas');
  const bas = await mesure(); note('petit écran, tout en bas', bas, !!bas?.bouton && (bas.lien || bas.bouton)[1] <= bas.barre[0]);
  await dors(35000); note('toujours les écrans corrigés, 35 secondes après', await etat(), (await etat())?.version === VERSION);
} catch (e) { note('ARRET', String(e.stack || e).slice(0, 600), false); photo('arret'); }
fs.writeFileSync(`${S}/console.txt`, consoles.join('\n')); await vivante('a la fin'); fs.writeFileSync(`${S}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
fs.writeFileSync(`${S}/resume.txt`, R.join('\n')); console.log(`\n${rates ? `${rates} NON` : 'TOUT OUI'}`); process.exit(rates ? 1 : 0);
