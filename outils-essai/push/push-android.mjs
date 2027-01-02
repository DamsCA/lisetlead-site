// Les notifications que nous envoyons, dans l'appli Android : la vraie route, par Google (jeton d'une heure, retire apres l'essai).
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
const calme = async () => { for (let vu = '', t = Date.now(), t0 = t; Date.now() - t < 50000 && Date.now() - t0 < 200000; await dors(3000)) { const p = gms(); if (p !== vu) { vu = p; t = Date.now(); } } };
/** Fermee par le telephone ? La raison qu'il donne, et on rouvre. */
const vivante = async (ou) => {
  if (sh(`pidof ${PKG}`).trim()) return true;
  const l = sh('logcat -d -v time').split('\n').filter((x) => /lisetlead/.test(x) && /Killing|died|dying|Fatal|crash|ANR/i.test(x)).slice(-4).map((x) => x.trim().slice(0, 260));
  note(`l'appli a ete fermee (${ou})`, l); return false;
};

const acces = process.env.ACCES, projet = 'lis-et-lead';
/** Le meme message que libs/ouiread/pushnatif.ts. */
const envoyer = async (token, titre, lien = '/defi') => {
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${projet}/messages:send`, { method: 'POST', headers: { Authorization: `Bearer ${acces}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: { token, data: { title: titre, message: 'Essai : les notifications marchent sur cet appareil.', body: JSON.stringify({ lien }), channelId: 'default' }, android: { priority: 'HIGH', ttl: '86400s' } } }) });
  const d = await r.json().catch(() => ({})); return r.ok ? 'parti' : `${r.status} ${d.error?.status} ${d.error?.message || ''}`.slice(0, 200);
};
const invoquer = (c, a = {}) => js(`window.__TAURI_INTERNALS__.invoke('plugin:native-bridge|${c}', ${JSON.stringify(a)}).then(r=>JSON.stringify(r??null),e=>'REFUS '+String(e))`, 40000);
const affichees = () => sh('dumpsys notification --noredact').split('NotificationRecord(').slice(1).filter((x) => x.includes(PKG));
/** L'appli est bien celle qu'on voit. */
const devant = () => sh('dumpsys activity activities').split('\n').some((x) => /topResumedActivity|mResumedActivity/.test(x) && x.includes(PKG));
const affichee = (titre) => affichees().some((x) => x.includes(titre));
const volet = async (titre) => { sh('cmd statusbar expand-notifications'); await dors(2500); sh('uiautomator dump /sdcard/v.xml'); const m = sh('cat /sdcard/v.xml').split('<node').find((x) => x.includes(titre)); return m && m.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number); };
const appuyer = async (titre) => { const b = await volet(titre); photo(`volet-${titre.split(' ').pop()}`); if (!b) return note(`« ${titre} » dans le volet`, 'absente', false); sh(`input tap ${(b[0] + b[2]) >> 1} ${(b[1] + b[3]) >> 1}`); await dors(1500); };
try {
  sh(`cmd locale set-app-locales ${PKG} --user 0 --locales fr-FR`); sh(`pm grant ${PKG} android.permission.POST_NOTIFICATIONS`); sh('logcat -G 8M'); await calme();
  await ouvrir(); await js("localStorage.setItem('lel-moi','1')");
  // Sur un telephone neuf, les services de Google se mettent a jour, redemarrent et emportent l'appli : on la rouvre.
  let dit = ''; for (let i = 0; i < 5; i++) { dit = await invoquer('push_token'); if (dit.startsWith('{') && sh(`pidof ${PKG}`).trim()) break; note(`adresse, essai ${i + 1}`, `${dit} ${sh(`pidof ${PKG}`).trim() || 'appli fermee'}`); await calme(); await ouvrir(); await js("localStorage.setItem('lel-moi','1')"); }
  const r = JSON.parse(dit); note("l'adresse donnee par Google", { type: r.type, longueur: r.token.length }, r.type === 'fcm' && /^[A-Za-z0-9_:-]{32,4096}$/.test(r.token));
  if (!r.token) throw new Error('pas d adresse');
  // 1. Un lecteur qui n'a pas dit oui : rien, meme si le serveur se trompait.
  note('envoi sans accord', await envoyer(r.token, 'Essai zero')); await dors(12000); note('sans son accord, rien ne se montre', String(affichee('Essai zero')), !affichee('Essai zero'));
  note('il accepte', await invoquer('set_reading_reminders', { enabled: true, reminders: [] }));
  // 2. L'appli ouverte.
  note('envoi, appli ouverte', await envoyer(r.token, 'Essai un')); note('elle se montre', String(!!(await jusqua(() => affichee('Essai un'), 45000))), affichee('Essai un')); await dors(1500); photo('appli-ouverte');
  await appuyer('Essai un'); note('un appui ouvre la page', String(await jusqua(async () => (await chemin()) === '/defi', 15000)) + ' ' + (await chemin()), (await chemin()) === '/defi'); await dors(3000); photo('apres-appui');
  // 3. L'appli derriere.
  sh('input keyevent 3'); await dors(4000); note('envoi, appli derriere', await envoyer(r.token, 'Essai deux', '/library')); note('elle se montre', String(!!(await jusqua(() => affichee('Essai deux'), 45000))), affichee('Essai deux'));
  await appuyer('Essai deux'); note('un appui ramene a sa page', String(await jusqua(async () => /^\/library/.test(await chemin()), 15000)) + ' ' + (await chemin()), /^\/library/.test(await chemin()) && devant());
  // 4. L'appli fermee (son programme arrete).
  sh('input keyevent 3'); await dors(6000); sh(`am kill ${PKG}`); await dors(3000); note("le programme de l'appli est arrete", sh(`pidof ${PKG}`).trim() || 'oui', !sh(`pidof ${PKG}`).trim());
  note('envoi, appli fermee', await envoyer(r.token, 'Essai trois')); note('elle se montre', String(!!(await jusqua(() => affichee('Essai trois'), 60000))), affichee('Essai trois'));
  note('la famille du telephone', (affichees().find((x) => x.includes('Essai trois')) || '').match(/channel=\S+/)?.[0] || '?');
  await appuyer('Essai trois'); await connecter(); note("un appui ouvre l'appli sur sa page", String(await jusqua(async () => (await chemin()) === '/defi', 30000)) + ' ' + (await chemin()), (await chemin()) === '/defi'); await dors(3000); photo('ouverte-a-froid');
  note('dite une seule fois', await invoquer('take_push_link'), (await invoquer('take_push_link')) === '{"link":""}');
  // 5. Fermee encore par Android, puis rouverte par son icone : l'appui d'avant ne revient pas.
  sh('input keyevent 3'); await dors(6000); sh(`am kill ${PKG}`); await dors(3000); sh(`am start -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -f 0x10200000 -n ${ACT}`); await connecter(); await dors(9000);
  note("rouverte par son icone, l'appui d'avant est oublie", await chemin(), (await chemin()) !== '/defi'); photo('par-l-icone');
} catch (e) { note('ARRET', String(e.stack || e).slice(0, 600), false); photo('arret'); }
fs.writeFileSync(`${S}/logcat.txt`, adb('logcat', '-d', '-v', 'time')); fs.writeFileSync(`${S}/resume.txt`, R.join('\n')); console.log(`\n${rates ? `${rates} NON` : 'TOUT OUI'}`); process.exit(rates ? 1 : 0);
