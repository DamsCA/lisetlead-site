// La story du podium dans l'appli Android, au matin du 1er janvier : la date du telephone simule est avancee et la reponse du serveur remplacee (pseudos inventes). Rien n'est compte dans l'audience.
import http from 'node:http';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const PKG = 'com.lisetlead.app', ACT = `${PKG}/com.bilingify.readest.MainActivity`;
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
let reponse = null, demandes = 0;
const repondre = (m) => { demandes++; void envoie('Fetch.fulfillRequest', { requestId: m.params.requestId, responseCode: 200, responseHeaders: [['Content-Type', 'application/json'], ['Access-Control-Allow-Origin', '*'], ['Access-Control-Allow-Headers', 'Authorization, Content-Type']].map(([name, value]) => ({ name, value })), body: Buffer.from(reponse).toString('base64') }); };
const entendre = (m) => {
  if (m.method === 'Fetch.requestPaused') return repondre(m);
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
          if (reponse) await envoie('Fetch.enable', { patterns: [{ urlPattern: '*/api/defi/bilan*' }] });
          return p.url;
        }
      } catch {}
    }
    // Les services de Google qui redemarrent emportent parfois l'appli : on la rouvre.
    if (!pid && i % 10 === 9) sh(`am start -n ${ACT}`);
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

const lire = (n) => fs.readFileSync(new URL(n, import.meta.url), 'utf8');
const bouton = (t) => js(`[...document.querySelectorAll('button')].some(b=>b.offsetParent&&b.innerText.trim().replace(/\\s+/g,' ')===${JSON.stringify(t)})`);
const passer = async () => { if (await bouton('Passer')) { await toucher('Passer'); await dors(1500); } };
const story = () => js("!!document.querySelector('.lb')");
const devant = () => (sh('dumpsys activity activities').match(/(?:topResumedActivity|mResumedActivity|ResumedActivity)[^\n]*/) || ['?'])[0].includes(PKG);
/** L'ecran montre : son titre, ce qui deborde, et la place des barres, de la croix et du bouton par rapport a l'heure et a la barre du bas. */
const mesure = () => js(`(()=>{const s=document.querySelector('.lb');if(!s)return null;const R=(e)=>{if(!e)return null;const b=e.getBoundingClientRect();return [Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]};
const c=s.querySelector('.lb__corps');const r=s.getBoundingClientRect();const dehors=[...s.querySelectorAll('h2,h3,p,li,button,b,strong,span,img')].filter((e)=>{const a=e.getBoundingClientRect();return a.width&&a.height&&!e.closest('.sr-only')&&!e.classList.contains('sr-only')&&!e.classList.contains('lb__lueur')&&(a.left<r.left-1||a.right>r.right+1)}).map((e)=>e.tagName+':'+e.textContent.slice(0,18));
return {n:(s.querySelector('.sr-only')?.textContent||'').match(/\\d+/)?.[0],titre:(s.querySelector('h2')?.textContent||'').replace(/\\s+/g,' '),haut:getComputedStyle(s).getPropertyValue('--haut'),bas:getComputedStyle(s).getPropertyValue('--bas'),barres:R(s.querySelector('.lb__barres')),croix:R(s.querySelector('.lb__croix')),bouton:R(s.querySelector('.lb-bouton')),cadre:R(s),long:!!c?.classList.contains('lb__corps--long'),zoom:c?.style.zoom||'1',grossi:s.style.getPropertyValue('--grossi'),defile:c?c.scrollHeight-c.clientHeight:null,dehors:dehors.slice(0,4)}})()`);
const droite = async () => { const [w, h, d] = await js('[innerWidth,innerHeight,devicePixelRatio]'); sh(`input tap ${Math.round(w * d * 0.8)} ${Math.round(h * d * 0.42)}`); };
const parcourir = async (nom, sansPhoto) => {
  for (let i = 1; i <= 9; i++) {
    await dors(1300); const m = await mesure(); if (!m) return note(`${nom} : ecran ${i}`, 'plus de story', false);
    if (!sansPhoto) photo(`${nom}-${i}`); note(`${nom} ${m.n}. ${m.titre}`, { barres: m.barres?.[1], croix: m.croix, bouton: m.bouton, cadre: m.cadre, zoom: m.zoom, grossi: m.grossi, long: m.long, defile: m.defile, dehors: m.dehors }, !m.dehors.length && (m.long || !(m.defile > 1)) && (!m.bouton || m.bouton[3] <= m.cadre[3]));
    if (await bouton('Lire mes 15 minutes')) return m;
    if (await bouton('Continuer')) await toucher('Continuer'); else await droite();
  }
};

try {
  sh('wm size 1080x2340'); sh('wm density 420'); sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`); 
  reseau(false); await calme(); sh('logcat -G 8M'); sh('logcat -c'); await deposer();
  // 1. Une premiere ouverture, sans reseau et sans story : l'accueil passe, un livre ouvert.
  await ouvrir(); await js("localStorage.setItem('lel-moi','1')"); note('ecrans de cette appli', await etat());
  await toucher('J’ai déjà mes livres'); await dors(4000); await passer();
  await ouvrirLivre('a'); await passer(); sh('input swipe 900 1200 200 1200 120'); await dors(2500); note('page du livre', await page()); sh('input keyevent 4'); await dors(2500); note('retour a la bibliotheque', await chemin());
  // 2. Le matin du 1er janvier, avec le reseau : elle s'ouvre seule.
  adb('root'); await dors(6000); adb('wait-for-device'); sh('settings put global auto_time 0'); sh('settings put global auto_time_zone 0'); sh('date -u 010108002027.00'); note('le telephone croit etre le', sh('date -u').trim(), /Jan\s+1 .*2027/.test(sh('date -u')));
  reseau(true); note('reseau revenu', String(!!(await jusqua(async () => /VALIDATED/.test(sh('dumpsys connectivity | grep NetworkAgentInfo')), 90000)))); await calme();
  reponse = lire('./bilan.json'); await ouvrir(); await js("localStorage.removeItem('lel-bilan-vu')"); await js('location.reload()'); note("la story s'ouvre toute seule", String(!!(await jusqua(story, 30000))), await story());
  await parcourir('story'); await toucher('Lire mes 15 minutes'); await dors(5000); photo('lire-mes-15-minutes'); note('« Lire mes 15 minutes » ouvre le livre en cours', `${await chemin()} page ${await page()}`, /reader/.test(await chemin()));
  // 3. La bulle, eteinte ; elle rouvre la story ; le bouton retour du telephone ferme la story, pas l'appli.
  await ouvrir(); await js('location.reload()'); await dors(12000); note('rouverte : elle ne revient pas toute seule', String(!(await story())), !(await story()));
  photo('bulle'); note('la bulle', await js("(()=>{const b=document.querySelector('.lb-bulle');if(!b)return null;const r=b.getBoundingClientRect();return {texte:b.innerText.replace(/\\s+/g,' '),vue:b.classList.contains('lb-bulle--vue'),place:[r.left,r.top,r.right,r.bottom].map(Math.round)}})()"), !!(await js("!!document.querySelector('.lb-bulle--vue')")));
  await toucher('Le podium de décembre'); note('la bulle rouvre la story', String(!!(await jusqua(story, 8000))), await story()); await dors(1500);
  if (await story()) sh('input keyevent 4'); await dors(1800); note('bouton retour : story fermee, appli toujours la', { story: await story(), appli: devant(), page: await chemin() }, !(await story()) && devant() && /^\/(library)?$/.test(await chemin()));
  // 4. Balayer vers le bas la ferme aussi ; doigt pose, elle attend.
  await toucher('Le podium de décembre'); if (!(await jusqua(story, 8000))) throw new Error('la bulle ne rouvre pas la story'); await dors(1200); const avant = (await mesure())?.n; sh('input swipe 540 1000 540 1000 7500'); note('doigt pose 7,5 s : elle attend', { avant, apres: (await mesure())?.n }, avant === (await mesure())?.n);
  await dors(6500); note('puis elle avance seule', { apres: (await mesure())?.n }, (await mesure())?.n !== avant); sh('input swipe 540 700 540 1700 180'); await dors(1500); note('balayer vers le bas la ferme', String(!(await story())), !(await story()));
  // 5. Un petit telephone, de plus en plus gros caracteres, le theme sombre, un lecteur qui n'a rien gagne puis un gagnant.
  sh('wm size 720x1280'); sh('wm density 320'); sh('cmd uimode night yes');
  for (const [taille, qui] of [['1.0', 2], ['1.3', 2], ['1.3', 1], ['1.8', 2]]) {
    sh(`settings put system font_scale ${taille}`); reponse = lire(qui === 1 ? './bilan.json' : './bilan-2.json');
    await ouvrir(); sh('cmd statusbar collapse'); await js("localStorage.removeItem('lel-bilan-vu')"); await js('location.reload()');
    note(`petit telephone, caracteres ${taille} : elle s'ouvre toute seule`, String(!!(await jusqua(story, 30000))), await story()); await parcourir(`petit-${taille}-${qui}`);
  }
  // La croix, sous un vrai doigt.
  const croix = await js("(()=>{const r=document.querySelector('.lb__croix').getBoundingClientRect();return [Math.round((r.x+r.width/2)*devicePixelRatio),Math.round((r.y+r.height/2)*devicePixelRatio)]})()");
  sh(`input tap ${croix[0]} ${croix[1]}`); await dors(1800); note('la croix ferme la story', String(!(await story())), !(await story())); sh('settings put system font_scale 1.3'); await ouvrir(); await dors(6000); photo('petit-bulle');
  note('demandes au serveur', demandes);
} catch (e) { note('ARRET', String(e.stack || e).slice(0, 600), false); photo('arret'); }
fs.writeFileSync(`${S}/console.txt`, consoles.join('\n')); await vivante('a la fin'); fs.writeFileSync(`${S}/logcat.txt`, adb('logcat', '-d', '-v', 'time'));
fs.writeFileSync(`${S}/resume.txt`, R.join('\n')); console.log(`\n${rates ? `${rates} NON` : 'TOUT OUI'}`); process.exit(rates ? 1 : 0);
